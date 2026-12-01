import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

import { navigateTo } from './nav';

/** WCAG 2.1 A y AA, como exige la definición de hecho. */
async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Espera a que acaben las animaciones (el diálogo entra con un fundido): axe mide el contraste final. */
async function settle(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
}

/** Oportunidades y embudo (paso 2.6). */
for (const theme of ['light', 'dark'] as const) {
  test(`mueve, crea y gana oportunidades en tema ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');
    await navigateTo(page, 'Oportunidades');
    await expect(page.getByRole('heading', { level: 1, name: 'Oportunidades' })).toBeVisible();
    const negotiation = page.getByRole('region', { name: 'Negociación' });
    await expect(
      negotiation.getByRole('link', { name: 'Renovación de prensas, línea 2' }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    // Sin ratón: el botón de mover acepta ← y →, y el cambio se anuncia.
    await page
      .getByRole('button', { name: 'Mover Renovación de prensas, línea 2, en Negociación' })
      .press('ArrowRight');
    await expect(
      page
        .getByRole('region', { name: 'Pendiente de firma' })
        .getByRole('link', { name: 'Renovación de prensas, línea 2' }),
    ).toBeVisible();
    await expect(
      page.getByText('Renovación de prensas, línea 2, movida a Pendiente de firma'),
    ).toBeAttached();

    await page.getByRole('button', { name: 'Tabla' }).click();
    await expect(
      page.getByRole('row', { name: /Revisión de compresores.*Calificación/ }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Nueva oportunidad' }).click();
    await page.getByRole('textbox', { name: /^Título/ }).fill('Línea de envasado');
    await page.getByRole('combobox', { name: /^Empresa/ }).fill('Globex');
    await page.getByRole('option', { name: /Globex Levante/ }).click();
    await expect(page.getByRole('combobox', { name: /^Empresa/ })).toHaveValue(
      'Globex Levante S.A.',
    );
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.getByRole('textbox', { name: /^Importe/ }).fill('12600');
    await page.getByRole('textbox', { name: /^Cierre previsto/ }).fill('26/02/2027');
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Línea de envasado' })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: 'Ganada', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await settle(page);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Dar por ganada' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Ganada el' })).toBeVisible();

    await navigateTo(page, 'Ajustes');
    await page.getByRole('link', { name: 'Etapas del embudo' }).click();
    await expect(page.getByRole('textbox', { name: 'Nombre 1' })).toHaveValue('Calificación');
    await expectNoA11yViolations(page);
  });
}
