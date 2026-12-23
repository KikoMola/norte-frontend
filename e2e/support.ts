import AxeBuilder from '@axe-core/playwright';
import { type Page, expect } from '@playwright/test';

/** WCAG 2.1 A y AA, como exige la definición de hecho; antes espera a que terminen las animaciones. */
export async function expectAccessible(page: Page): Promise<void> {
  await settle(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
  // Nada se sale por los lados: a 390 px tiene que caber todo.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

/** Espera a que terminen las animaciones de entrada y salida de las capas flotantes. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
}

export const THEMES = ['light', 'dark'] as const;

export async function openIn(page: Page, theme: (typeof THEMES)[number], path = '/') {
  await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
  await page.goto(path);
}

/** Elige en un combobox escribiendo parte del nombre. */
export async function pick(page: Page, field: RegExp | string, query: string, option: RegExp) {
  await page.getByRole('combobox', { name: field }).first().fill(query);
  await page.getByRole('option', { name: option }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}
