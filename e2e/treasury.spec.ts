import { expect, test } from '@playwright/test';

import { THEMES, expectAccessible, openIn } from './support';

/** Un extracto Norma 43 con un ingreso de 942,35 € y un cargo de 12,00 €, con eñes en Latin-1. */
const STATEMENT = [
  '11210004180200051332261201261231200000001824050978',
  '22    0418261220261220020002000000000942350000000000',
  '2301ACME IBERICA A\u00d1O 2026',
  '22    0418261221261221170001000000000012000000000000',
  '2301COMISION TARJETA',
  '88999999999999999999',
].join('\r\n');

for (const theme of THEMES) {
  test(`importar un extracto y conciliarlo en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme, '/tesoreria');
    await expect(page.getByRole('heading', { name: 'Tesorería', level: 1 })).toBeVisible();
    await expect(page.getByText('Vencido sin cobrar')).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Bancos' }).click();
    await page.getByRole('link', { name: 'Cuenta principal' }).click();
    await expect(page.getByText('ES91 2100 0418 4502 0005 1332')).toBeVisible();
    await expectAccessible(page);
    const file = page.locator('input[type=file]');
    await file.setInputFiles({
      name: 'foto.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('esto no es un extracto'),
    });
    await expect(page.getByText('no es un extracto Norma 43 válido')).toBeVisible();
    await file.setInputFiles({
      name: 'extracto.n43',
      mimeType: 'text/plain',
      buffer: Buffer.from(STATEMENT, 'latin1'),
    });
    await expect(page.getByText('2 movimientos importados')).toBeVisible();

    // Norte propone el vencimiento que suma lo mismo, ya marcado.
    await page.getByRole('button', { name: 'ACME IBERICA AÑO 2026' }).click();
    const dialog = page.getByRole('dialog');
    const reconcile = dialog.getByRole('button', { name: 'Conciliar' });
    await expect(dialog.getByRole('checkbox', { name: /Acme Ibérica/ })).toBeChecked();
    await expectAccessible(page);
    await reconcile.click();
    await expect(page.getByText('Movimiento conciliado')).toBeVisible();

    await page.getByRole('button', { name: 'COMISION TARJETA' }).click();
    await dialog.getByRole('button', { name: 'No es de una factura' }).click();
    await dialog.getByRole('textbox', { name: /^Qué es/ }).fill('Comisión');
    await dialog.getByRole('button', { name: 'Apartar movimiento' }).click();
    await expect(page.getByText('Movimiento apartado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'COMISION TARJETA' })).toBeHidden();
  });

  test(`girar una remesa y devolver un recibo en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme, '/tesoreria/remesas');
    await page.getByRole('link', { name: 'Nueva remesa' }).click();
    await expect(page.getByText('2 elegidos')).toBeVisible();
    await expect(page.getByText(/1\.?210,00/)).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Crear remesa' }).click();

    await expect(page.getByRole('heading', { name: /^Remesa RE/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fichero SEPA' })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar como cobrada' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar como cobrada' }).click();
    await page
      .getByRole('button', { name: /^Devolver el recibo/ })
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Devolver' }).click();
    await expect(page.getByRole('cell', { name: 'Devuelto' })).toBeVisible();
    await expectAccessible(page);
  });
}

test('cobrar un vencimiento desde su fila', async ({ page }) => {
  await openIn(page, 'light', '/tesoreria/vencimientos');
  await expect(page.getByText('Vencido').first()).toBeVisible();
  await expectAccessible(page);
  await page
    .getByRole('button', { name: /^Cobrar F/ })
    .first()
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText(/^Cobro de F.* registrado$/)).toBeVisible();
});

test('alta de cuenta con IBAN incorrecto y revocar un mandato', async ({ page }) => {
  await openIn(page, 'light', '/tesoreria/bancos/nueva');
  await expectAccessible(page);
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Cuenta nueva');
  const iban = page.getByRole('textbox', { name: /^IBAN/ });
  await iban.fill('ES00');
  await page.getByRole('button', { name: 'Guardar cuenta' }).click();
  await expect(page.getByText('El IBAN no es válido').first()).toBeVisible();
  await iban.fill('ES76 2077 0024 0031 0257 5766');
  await page.getByRole('button', { name: 'Guardar cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta nueva', level: 1 })).toBeVisible();

  await openIn(page, 'light', '/tesoreria/mandatos');
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Revocar el mandato/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar' }).click();
  await expect(page.getByText('Revocado', { exact: true })).toBeVisible();
});
