import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/**
 * Criterio de salida del hito 1 contra el stack real (paso 1.21): crear un cliente y dos productos, emitir una factura,
 * recibirla por correo con el PDF y marcarla cobrada. El correo se comprueba en Mailpit (http://localhost:8025), que
 * levanta `just up` en norte-backend.
 */
const MAILPIT = 'http://localhost:8025';

/** CIF con letra B y dígito de control válido, para no chocar con el NIF único por tenant. */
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

async function createProduct(page: Page, reference: string, name: string, price: string) {
  await page.goto('/productos/nuevo');
  await page.getByRole('textbox', { name: /^Referencia/ }).fill(reference);
  await page.getByRole('textbox', { name: /^Nombre/ }).fill(name);
  await page.getByRole('textbox', { name: /^Precio unitario/ }).fill(price);
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

async function pickProduct(page: Page, line: number, query: string, name: string) {
  await page
    .getByRole('group', { name: `Línea ${line}` })
    .getByRole('combobox', { name: 'Producto' })
    .fill(query);
  await page.getByRole('option', { name: new RegExp(name) }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

test('hito 1: cliente, dos productos, factura emitida, enviada por correo con PDF y cobrada', async ({
  page,
  request,
}) => {
  const run = Date.now().toString(36).toUpperCase();
  const customer = `Cliente Real ${run} S.L.`;
  const email = `facturas-${run.toLowerCase()}@cliente.test`;

  await signIn(page, 'ana');

  // Cliente.
  await page.goto('/empresas/nueva');
  await page.getByLabel('Razón social').fill(customer);
  await page.getByLabel('NIF').fill(randomCif());
  await page.getByLabel('Correo de facturación').fill(email);
  await page.getByRole('button', { name: 'Guardar empresa' }).click();
  await expect(page.getByRole('heading', { level: 1, name: customer })).toBeVisible();

  // Dos productos.
  await createProduct(page, `MO-${run}`, `Mano de obra ${run}`, '40');
  await createProduct(page, `MAT-${run}`, `Material ${run}`, '12,35');

  // Factura: 3 × 40 + 2 × 12,35 = 144,70; IVA 21 % = 30,39; total 175,09.
  await page.goto('/facturas/nueva');
  await page.getByRole('combobox', { name: /^Cliente/ }).fill(run.toLowerCase());
  await page.getByRole('option', { name: new RegExp(customer) }).click();
  await pickProduct(page, 1, `mo-${run.toLowerCase()}`, `Mano de obra ${run}`);
  await page
    .getByRole('group', { name: 'Línea 1' })
    .getByRole('textbox', { name: /^Cantidad/ })
    .fill('3');
  await page.getByRole('button', { name: 'Añadir línea' }).click();
  await pickProduct(page, 2, `mat-${run.toLowerCase()}`, `Material ${run}`);
  await page
    .getByRole('group', { name: 'Línea 2' })
    .getByRole('textbox', { name: /^Cantidad/ })
    .fill('2');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByText(/175,09\s€/)).toBeVisible();

  await page.getByRole('button', { name: 'Emitir factura' }).click();
  const heading = page.getByRole('heading', { level: 1, name: /^Factura F\d{4}-\d{5}$/ });
  await expect(heading).toBeVisible();
  const number = (await heading.textContent())!.replace('Factura ', '').trim();
  await expectNoAxeViolations(page);

  // PDF: enlace firmado de SeaweedFS.
  const pdfLink = await page.evaluate(
    async (url) => {
      const response = await fetch(url, { credentials: 'include' });
      return (await response.json()) as { url: string };
    },
    `/api/v1/invoices/${page.url().split('/').pop()}/pdf`,
  );
  const pdf = await request.get(pdfLink.url);
  expect(pdf.ok()).toBe(true);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // Correo con el PDF adjunto.
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  const send = page.getByRole('dialog', { name: `Enviar la factura ${number}` });
  await expect(send.getByRole('textbox', { name: /^Para/ })).toHaveValue(email);
  await send.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByText(`Enviada a ${email}`)).toBeVisible();
  await expect
    .poll(async () => {
      const search = await request.get(
        `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
      );
      const { messages } = (await search.json()) as {
        messages: { Attachments: number; Subject: string }[];
      };
      return messages.map((message) => ({
        attachments: message.Attachments,
        hasNumber: message.Subject.includes(number),
      }));
    })
    .toEqual([{ attachments: 1, hasNumber: true }]);

  // Cobro del total.
  await page.getByRole('button', { name: 'Registrar cobro' }).click();
  const payment = page.getByRole('dialog', { name: 'Registrar cobro' });
  await expect(payment.getByRole('textbox', { name: /^Importe/ })).toHaveValue('175,09');
  await payment.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('Cobrada', { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto('/facturas');
  await expect(
    page.getByRole('row', { name: new RegExp(`${number}.*${customer}.*175,09\\s€.*Cobrada`) }),
  ).toBeVisible();
});
