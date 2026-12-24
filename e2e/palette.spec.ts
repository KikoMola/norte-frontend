import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/** WCAG 2.1 A y AA, como exige la definición de hecho. */
async function expectNoA11yViolations(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Paleta de comandos (paso 2.8). */
for (const theme of ['light', 'dark'] as const) {
  test(`busca y navega con Ctrl+K en tema ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.keyboard.press('Control+k');
    const palette = page.getByRole('combobox', { name: 'Buscar o ejecutar una acción' });
    await expect(palette).toBeFocused();
    await expect(page.getByRole('option', { name: 'Nueva oportunidad' })).toBeVisible();
    await expectNoA11yViolations(page);

    await palette.fill('prensas');
    await expect(page.getByRole('option', { name: /Renovación de prensas/ })).toBeVisible();
    await palette.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Renovación de prensas, línea 2' }),
    ).toBeVisible();

    // También desde el botón de la barra superior, y Escape la cierra.
    await page.getByRole('button', { name: /Buscar clientes, facturas/ }).click();
    await page.getByRole('combobox', { name: 'Buscar o ejecutar una acción' }).fill('globex');
    await page.getByRole('option', { name: /Globex Levante.*A58818501/ }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Globex Levante S.A.' }),
    ).toBeVisible();

    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
