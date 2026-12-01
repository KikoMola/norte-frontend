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

/** Actividades, agenda y «Tus tareas de hoy» (paso 2.7). */
for (const theme of ['light', 'dark'] as const) {
  test(`registra y completa actividades en tema ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');

    const today = page.getByRole('region', { name: 'Tus tareas de hoy' });
    await expect(
      today.getByRole('link', { name: 'Llamar a Lucía por la propuesta' }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await navigateTo(page, 'Actividades');
    await expect(page.getByRole('heading', { level: 1, name: 'Actividades' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Preparar la oferta.*atrasada/ })).toBeVisible();
    await expectNoA11yViolations(page);

    await page
      .getByRole('checkbox', { name: 'Marcar «Preparar la oferta de mantenimiento» como hecha' })
      .click();
    await expect(page.getByRole('row', { name: /Preparar la oferta/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Agenda' }).click();
    await expect(page.getByRole('heading', { level: 2, name: /^Semana del/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Llamar a Lucía por la propuesta/ })).toBeVisible();
    await expectNoA11yViolations(page);

    await navigateTo(page, 'Empresas');
    await page.getByRole('main').getByRole('link', { name: 'Acme Ibérica S.L.' }).first().click();
    await page.getByRole('link', { name: 'Registrar actividad' }).click();
    await expect(page.getByRole('combobox', { name: /^Empresa/ })).toHaveValue('Acme Ibérica S.L.');
    await page.getByRole('textbox', { name: /^Asunto/ }).fill('Visitar la planta');
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(
      page.getByRole('status').getByText('Actividad «Visitar la planta» guardada.'),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Acme Ibérica S.L.' })).toBeVisible();
  });
}
