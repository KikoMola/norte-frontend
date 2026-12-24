import { expect, test } from '@playwright/test';

import { THEMES, expectAccessible, openIn } from './support';

for (const theme of THEMES) {
  test(`escribir un asiento, verlo en el mayor y anularlo en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme, '/contabilidad');
    await expect(page.getByRole('heading', { name: 'Libro diario' })).toBeVisible();
    await expect(page.getByText('Comisión del banco')).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Nuevo asiento' }).click();
    await page.getByRole('textbox', { name: /^Concepto/ }).fill('Alquiler de diciembre');
    const line = (n: number) => page.getByRole('group', { name: `Apunte ${n}` });
    const save = page.getByRole('button', { name: 'Guardar asiento' });
    await line(1).getByRole('combobox').fill('621');
    await page.getByRole('option', { name: /621/ }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await line(1).getByRole('textbox', { name: 'Debe' }).fill('900,50');
    await line(2).getByRole('combobox').fill('bancos');
    await page.getByRole('option', { name: /572/ }).click();
    await expect(save).toBeDisabled();
    await line(2).getByRole('textbox', { name: 'Haber' }).fill('900,50');
    await expect(save).toBeEnabled();
    await expectAccessible(page);
    await save.click();

    await expect(page.getByRole('heading', { name: /^Asiento A/ })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: /621 Arrendamientos/ }).click();
    await expect(page.getByRole('heading', { name: /^621/ })).toBeVisible();
    await expect(page.getByText('Alquiler de diciembre')).toBeVisible();
    await expect(page.getByText(/1\.?800,50/).first()).toBeVisible();
    await expectAccessible(page);

    await page.goBack();
    await page.getByRole('button', { name: 'Anular asiento' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Anular asiento' }).click();
    await expect(page.getByText('Anula el asiento')).toBeVisible();
  });

  test(`sumas y saldos y ejercicios en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme, '/contabilidad/sumas-y-saldos');
    await expect(page.getByText('Ingresos')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Ejercicios' }).click();
    await expectAccessible(page);
    const last = new Date().getUTCFullYear() - 1;
    await page.getByRole('button', { name: `Cerrar ${last}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: `Cerrar ${last}` })
      .click();
    await expect(page.getByText('Cerrado', { exact: true })).toBeVisible();
  });
}

test('añadir una cuenta al plan', async ({ page }) => {
  await openIn(page, 'light', '/contabilidad/cuentas');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Nueva cuenta' }).click();
  const dialog = page.getByRole('dialog');
  const code = dialog.getByRole('textbox', { name: /^Código/ });
  await code.fill('430');
  await dialog.getByRole('textbox', { name: /^Nombre/ }).fill('Clientes de Portugal');
  await dialog.getByRole('button', { name: 'Guardar cuenta' }).click();
  await expect(dialog.getByText('Ya hay una cuenta con ese código.')).toBeVisible();
  await code.fill('4301');
  await dialog.getByRole('button', { name: 'Guardar cuenta' }).click();
  await expect(page.getByRole('link', { name: '4301' })).toBeVisible();
});
