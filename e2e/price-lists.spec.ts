import { expect, test } from '@playwright/test';

import { navigateTo } from './nav';
import { THEMES, expectAccessible, openIn, pick } from './support';

for (const theme of THEMES) {
  test(`crea una tarifa y su precio llega al presupuesto en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme);
    await navigateTo(page, 'Productos');
    await page.getByRole('link', { name: 'Tarifas' }).click();
    await expect(page.getByRole('row', { name: /Constructoras.*5\s%/ })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Nueva tarifa' }).click();
    await page.getByRole('textbox', { name: /^Nombre/ }).fill('constructoras');
    await page.getByRole('button', { name: 'Añadir excepción' }).click();
    const rule = page.getByRole('group', { name: 'Excepción 1' });
    await rule.getByRole('combobox', { name: 'Producto o familia' }).fill('materia');
    await page.getByRole('option', { name: /Materiales/ }).click();
    await rule.getByRole('combobox', { name: 'Se aplica' }).click();
    await page.getByRole('option', { name: 'Descuento %' }).click();
    await rule.getByRole('textbox', { name: 'Descuento %' }).fill('12,5');
    await pick(page, 'Añadir cliente', 'acme', /Acme/);
    await expect(page.getByRole('button', { name: 'Quitar a Acme Ibérica S.L.' })).toBeVisible();
    await expectAccessible(page);
    // El nombre ya existe: el error del servidor cae en su campo.
    await page.getByRole('button', { name: 'Guardar tarifa' }).click();
    const name = page.getByRole('textbox', { name: /^Nombre/ });
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await name.fill('Reformas');
    await page.getByRole('button', { name: 'Guardar tarifa' }).click();
    await expect(page.getByRole('row', { name: /Reformas/ })).toBeVisible();

    await navigateTo(page, 'Presupuestos');
    await page.getByRole('link', { name: 'Nuevo presupuesto' }).first().click();
    await pick(page, /^Cliente/, 'acme', /Acme/);
    const line = page.getByRole('group', { name: 'Línea 1' });
    await line.getByRole('combobox', { name: 'Producto' }).fill('cem');
    await page.getByRole('option', { name: /cemento/ }).click();
    await expect(line.getByRole('textbox', { name: /^Dto/ })).toHaveValue('12,5');
  });
}

test('ordena el catálogo en familias', async ({ page }) => {
  await openIn(page, 'light', '/productos/familias');
  await expect(page.getByRole('button', { name: 'Quitar «Materiales»' })).toBeDisabled();
  await page.getByRole('button', { name: 'Añadir familia' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la familia 3' }).fill('Herramienta');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar familias' }).click();
  await expect(page.getByRole('status').getByText('Familias guardadas')).toBeVisible();

  await navigateTo(page, 'Productos');
  await page.getByRole('link', { name: 'Azulejo blanco 20×20' }).click();
  await page.getByRole('combobox', { name: /^Familia/ }).click();
  await page.getByRole('option', { name: 'Herramienta' }).click();
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await page.getByRole('link', { name: 'Familias' }).click();
  await expect(page.getByRole('button', { name: 'Quitar «Herramienta»' })).toBeDisabled();
});
