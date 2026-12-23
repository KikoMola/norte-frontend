import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

import { navigateTo, showAccount } from './nav';

/** WCAG 2.1 A y AA, como exige la definición de hecho. */
async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    });

    test('crea una empresa y la ve en el listado', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1, name: /Hola, Ana/ })).toBeVisible();
      await expectNoA11yViolations(page);

      await navigateTo(page, 'Empresas');
      await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
      await expect(page.getByRole('cell', { name: 'Acme Ibérica S.L.' })).toBeVisible();
      await expect(page).toHaveTitle('Empresas · Norte');
      await expectNoA11yViolations(page);

      await page.getByRole('link', { name: 'Nueva empresa' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Nueva empresa' })).toBeVisible();
      await expectNoA11yViolations(page);

      // Primero un NIF que ya existe: el 409 aparece en el campo NIF.
      await page.getByRole('textbox', { name: /^Razón social/ }).fill('Bodegas Valdejalón S.C.');
      await page.getByRole('textbox', { name: /^NIF/ }).fill('B12345674');
      await page.getByRole('button', { name: 'Guardar empresa' }).click();
      await expect(page.getByText('Ya existe una empresa con ese NIF.')).toBeVisible();
      await expect(page.getByRole('textbox', { name: /^NIF/ })).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await expectNoA11yViolations(page);

      await page.getByRole('textbox', { name: /^NIF/ }).fill('f50218874');
      await page.getByRole('button', { name: 'Guardar empresa' }).click();

      await expect(
        page.getByRole('status').getByText('Empresa «Bodegas Valdejalón S.C.» dada de alta.'),
      ).toBeVisible();

      // Ficha (paso 1.10): migas, pestañas con su URL y resumen.
      await expect(
        page.getByRole('heading', { level: 1, name: 'Bodegas Valdejalón S.C.' }),
      ).toBeVisible();
      await expect(
        page
          .getByRole('navigation', { name: 'Migas de pan' })
          .getByRole('link', { name: 'Empresas' }),
      ).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Resumen' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.getByRole('tabpanel').getByText('F50218874')).toBeVisible();
      await expectNoA11yViolations(page);

      // Pestañas con teclado: la flecha activa Contactos y cambia la URL.
      await page.getByRole('tab', { name: 'Resumen' }).focus();
      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/contactos$/);
      await expect(page.getByRole('tab', { name: /^Contactos/ })).toHaveAttribute(
        'aria-selected',
        'true',
      );

      // Alta de contacto con su función en app-select.
      await page.getByRole('link', { name: 'Añadir contacto' }).click();
      await page.getByRole('textbox', { name: /^Nombre/ }).fill('Lucía');
      await page.getByRole('textbox', { name: /^Apellidos/ }).fill('Marín');
      await page.getByRole('combobox', { name: /^Función/ }).click();
      // Contraste y roles con la lista abierta, ya terminada su animación de entrada.
      await page
        .getByRole('listbox')
        .evaluate((list) => Promise.all(list.getAnimations().map((a) => a.finished)));
      await page.getByRole('option', { name: 'Facturación' }).hover();
      await expectNoA11yViolations(page);
      await page.getByRole('option', { name: 'Facturación' }).click();
      await expect(page.getByRole('combobox', { name: /^Función/ })).toHaveText(/Facturación/);
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expectNoA11yViolations(page);
      await page.getByRole('button', { name: 'Guardar contacto' }).click();
      await expect(page.getByRole('status').getByText('Contacto «Lucía» guardado.')).toBeVisible();
      await expect(page.getByRole('tabpanel').getByText('Lucía Marín')).toBeVisible();
      await expect(page.getByRole('tab', { name: /^Contactos/ })).toContainText('1');
      await expectNoA11yViolations(page);

      await page
        .getByRole('navigation', { name: 'Migas de pan' })
        .getByRole('link', { name: 'Empresas' })
        .click();
      await expect(page.getByRole('cell', { name: 'Bodegas Valdejalón S.C.' })).toBeVisible();
      await expect(page.getByRole('cell', { name: 'F50218874' })).toBeVisible();
    });
  });
}

test('se usa solo con teclado', async ({ page }) => {
  await page.goto('/empresas/nueva');
  await expect(page.getByRole('heading', { level: 1, name: 'Nueva empresa' })).toBeVisible();
  await page.getByRole('textbox', { name: /^Razón social/ }).focus();
  await page.keyboard.type('Ferretería Moncayo');
  await page.keyboard.press('Tab'); // nombre comercial
  await page.keyboard.press('Tab');
  await page.keyboard.type('25471109N');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Ferretería Moncayo' })).toBeVisible();
});

test('busca empresas y muestra el estado vacío', async ({ page }) => {
  await page.goto('/empresas');
  await page.getByRole('searchbox', { name: 'Buscar empresas' }).fill('no existe');
  await expect(page.getByText('Ninguna empresa coincide con «no existe»')).toBeVisible();
  await expectNoA11yViolations(page);
});

test('cambia de idioma', async ({ page }) => {
  await page.goto('/empresas');
  await showAccount(page);
  await page.getByRole('button', { name: 'Cambiar el idioma a English' }).last().click();
  // En el móvil cierra el cajón, que deja lo de detrás fuera del árbol de accesibilidad.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { level: 1, name: 'Companies' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
