import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/**
 * Criterio de salida del hito 2 contra el stack real (paso 2.9):
 *  - Un comercial crea una oportunidad, la mueve por el embudo, registra una llamada, recibe el recordatorio y la gana.
 *  - Un tenant sin el CRM activo no ve nada de esto.
 *
 * El recordatorio lo envía JobRunr (mira cada 15 s) y se comprueba en Mailpit (http://localhost:8025). El tenant sin
 * CRM es «Solo-ERP» (33333333-…), con su administradora erika:
 *   just provision-tenant --tenant-id=33333333-3333-3333-3333-333333333333 --name=Solo-ERP --admin-username=erika
 *        --admin-email=erika@soloerp.test --modules=invoicing
 * y su contraseña de desarrollo «erika» (como ana/ana y bruno/bruno).
 */
const MAILPIT = 'http://localhost:8025';

function randomCif(): string {
  const digits = Array.from({ length: 7 }, () => Math.floor(Math.random() * 10));
  let sum = 0;
  digits.forEach((n, i) => {
    if (i % 2 === 1) {
      sum += n;
    } else {
      const doubled = n * 2;
      sum += Math.floor(doubled / 10) + (doubled % 10);
    }
  });
  return `B${digits.join('')}${(10 - (sum % 10)) % 10}`;
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL(/localhost:8180/);
  await page.fill('#username', user);
  await page.click('#kc-login');
  await page.fill('#password', user);
  await page.click('#kc-login');
  await page.waitForURL((url) => url.origin === 'http://localhost:4200');
  await expect(page.getByRole('button', { name: 'Cerrar sesión' }).first()).toBeVisible();
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Hora local dentro de unos minutos, «HH:MM», para que el recordatorio «a la hora» llegue durante el test. */
function inMinutes(minutes: number): { date: string; time: string } {
  const at = new Date(Date.now() + minutes * 60_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    date: `${pad(at.getDate())}/${pad(at.getMonth() + 1)}/${at.getFullYear()}`,
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
}

test('hito 2: oportunidad por el embudo, llamada con recordatorio por correo y ganada', async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const run = Date.now().toString(36).toUpperCase();
  const company = `Cliente CRM ${run} S.L.`;
  const title = `Renovación de prensas ${run}`;
  const call = `Llamar por la propuesta ${run}`;

  await signIn(page, 'ana');

  await page.goto('/empresas/nueva');
  await page.getByLabel('Razón social').fill(company);
  await page.getByLabel('NIF').fill(randomCif());
  await page.getByRole('button', { name: 'Guardar empresa' }).click();
  await expect(page.getByRole('heading', { level: 1, name: company })).toBeVisible();

  // Oportunidad desde la pestaña de la empresa: la empresa ya viene puesta.
  await page.getByRole('tab', { name: 'Oportunidades' }).click();
  await page.getByRole('link', { name: 'Nueva oportunidad' }).click();
  await expect(page.getByRole('combobox', { name: /^Empresa/ })).toHaveValue(company);
  await page.getByRole('textbox', { name: /^Título/ }).fill(title);
  await page.getByRole('textbox', { name: /^Importe/ }).fill('18400');
  await page.getByRole('textbox', { name: /^Cierre previsto/ }).fill(inMinutes(60 * 24 * 30).date);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

  // Por el embudo con el teclado: de Calificación a Negociación.
  await page.goto('/oportunidades');
  const move = (stage: string) => page.getByRole('button', { name: `Mover ${title}, en ${stage}` });
  await move('Calificación').press('ArrowRight');
  await expect(
    page.getByRole('region', { name: 'Propuesta enviada' }).getByRole('link', { name: title }),
  ).toBeVisible();
  await move('Propuesta enviada').press('ArrowRight');
  await expect(
    page.getByRole('region', { name: 'Negociación' }).getByRole('link', { name: title }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  // Llamada desde la ficha, con recordatorio a la hora, dentro de dos minutos.
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('link', { name: 'Registrar actividad' }).click();
  await page.getByRole('textbox', { name: /^Asunto/ }).fill(call);
  const when = inMinutes(2);
  await page.getByRole('textbox', { name: /^Fecha/ }).fill(when.date);
  await page.getByRole('textbox', { name: /^Hora/ }).fill(when.time);
  await page.getByRole('combobox', { name: /^Recordatorio/ }).click();
  await page.getByRole('option', { name: 'A la hora' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('link', { name: call })).toBeVisible();

  // El recordatorio llega a ana@acme.test cuando JobRunr lo procesa.
  const query = encodeURIComponent(`subject:"Recordatorio: ${call}"`);
  await expect
    .poll(
      async () => {
        const found = await (await request.get(`${MAILPIT}/api/v1/search?query=${query}`)).json();
        return found.messages.length;
      },
      { timeout: 200_000, intervals: [5_000] },
    )
    .toBe(1);
  const found = await (await request.get(`${MAILPIT}/api/v1/search?query=${query}`)).json();
  expect(found.messages[0].To[0].Address).toBe('ana@acme.test');

  // Y se gana.
  await page.getByRole('button', { name: 'Ganada', exact: true }).click();
  await page.getByRole('button', { name: 'Dar por ganada' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ganada el' })).toBeVisible();
  await page.goto('/oportunidades');
  await expect(
    page.getByRole('region', { name: 'Ganadas este mes' }).getByRole('link', { name: title }),
  ).toBeVisible();
});

test('hito 2: un tenant sin el CRM no ve nada del CRM', async ({ page }) => {
  await signIn(page, 'erika');

  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  await expect(nav.getByRole('link', { name: 'Facturas', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Oportunidades' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Actividades' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cifras del embudo' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Tus tareas de hoy' })).toHaveCount(0);

  // Ni escribiendo la dirección, ni en la paleta, ni en la API.
  await page.goto('/oportunidades');
  await expect(page).toHaveURL('http://localhost:4200/');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('option', { name: 'Nueva oportunidad' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const api = await page.request.get('/api/v1/opportunities');
  expect(api.status()).toBe(403);
  expect((await api.json()).code).toBe('module.disabled');
});
