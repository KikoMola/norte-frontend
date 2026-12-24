import { expect, test } from '@playwright/test';

import { THEMES, expectAccessible, openIn, pick } from './support';

for (const theme of THEMES) {
  test(`recontar un producto y ver el movimiento en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme, '/inventario');
    await expect(page.getByRole('heading', { name: 'Existencias' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Saco de cemento de 25 kg' })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Recuento' }).click();
    await pick(page, /^Producto/, 'cemento', /cemento/);
    await expect(page.getByText(/^Constan/)).toBeVisible();
    await page.getByRole('textbox', { name: /^Hay/ }).fill('77');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Guardar recuento' }).click();
    await expect(page.getByText('Recuento guardado')).toBeVisible();

    await page.getByRole('link', { name: 'Saco de cemento de 25 kg' }).click();
    await expect(page.getByText('77 ud.')).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Existencias' }).click();
    await page.getByRole('link', { name: 'Movimientos' }).click();
    await expect(page.getByText(/Recuento/).first()).toBeVisible();
    await expectAccessible(page);
  });
}

test('un traspaso no puede sacar más de lo que hay', async ({ page }) => {
  await openIn(page, 'light', '/inventario/traspaso');
  await pick(page, /^Producto/, 'cemento', /cemento/);
  const quantity = page.getByRole('textbox', { name: /^Cantidad/ });
  await quantity.fill('99999');
  await page.getByRole('button', { name: 'Guardar traspaso' }).click();
  await expect(page.getByText('No hay bastantes existencias en ese almacén.')).toBeVisible();
  await expectAccessible(page);
  await quantity.fill('5');
  await page.getByRole('button', { name: 'Guardar traspaso' }).click();
  await expect(page.getByText('Traspaso guardado')).toBeVisible();
});

test('los almacenes se crean y no se archiva el que tiene existencias', async ({ page }) => {
  await openIn(page, 'light', '/inventario/almacenes');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Nuevo almacén' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /^Nombre/ }).fill('Furgoneta');
  await dialog.getByRole('button', { name: 'Guardar almacén' }).click();
  await expect(page.getByText('Almacén «Furgoneta» guardado')).toBeVisible();

  await page.getByRole('button', { name: 'Editar «Tienda»' }).click();
  await dialog.getByRole('checkbox', { name: /^Archivado/ }).click();
  await dialog.getByRole('button', { name: 'Guardar almacén' }).click();
  await expect(dialog.getByText('El almacén todavía tiene existencias.')).toBeVisible();
  await expectAccessible(page);
});
