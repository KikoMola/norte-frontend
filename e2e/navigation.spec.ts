import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** En el móvil la navegación es un cajón modal: foco dentro, Escape lo cierra y navegar también. */
for (const theme of ['light', 'dark'] as const) {
  test(`cajón de navegación en el móvil en tema ${theme}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'movil-390', 'Solo existe por debajo de 900 px.');
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // La barra lateral de escritorio no se ve: no roba la pantalla al contenido.
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();

    const open = page.getByRole('button', { name: 'Abrir el menú' });
    await open.click();
    const drawer = page.getByRole('dialog', { name: 'Navegación principal' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('button', { name: /Contraer/ })).toHaveCount(0);
    await page.waitForFunction(() =>
      document.getAnimations().every((animation) => animation.playState !== 'running'),
    );
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(open).toBeFocused();

    await open.click();
    await drawer.getByRole('link', { name: 'Facturas', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Facturas' })).toBeVisible();
  });
}
