import { expect, test } from '@playwright/test';

import { navigateTo } from './nav';
import { THEMES, expectAccessible, openIn, pick } from './support';

/** Criterio de salida del hito 4: pedir, recibir por partes, registrar la factura y pagarla. */
for (const theme of THEMES) {
  test(`de pedido a proveedor a factura pagada en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme);
    await navigateTo(page, 'Pedidos a proveedor');
    await expect(page.getByRole('row', { name: /PC\d{4}-00002.*Enviado/ })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Nuevo pedido' }).first().click();
    await pick(page, /^Proveedor/, 'turia', /Distribuciones Turia/);
    const line = page.getByRole('group', { name: 'Línea 1' });
    await line.getByRole('combobox', { name: 'Producto' }).fill('pin');
    await page.getByRole('option', { name: /Pintura/ }).click();
    // El precio de compra no se propone: lo dice el proveedor.
    await expect(line.getByRole('textbox', { name: /^Precio/ })).toHaveValue('');
    await line.getByRole('textbox', { name: /^Cantidad/ }).fill('10');
    await line.getByRole('textbox', { name: /^Precio/ }).fill('30');
    await page.getByRole('button', { name: 'Guardar pedido' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Pedido PC/ })).toBeVisible();

    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await dialog.getByRole('button', { name: 'Enviar' }).click();
    await page.getByRole('button', { name: 'Recibir' }).click();
    await dialog.getByRole('textbox', { name: /Pintura/ }).fill('6');
    await dialog.getByRole('textbox', { name: /^Albarán del proveedor/ }).fill('ALB-9');
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Registrar recepción' }).click();
    await expect(page.getByRole('link', { name: /^RC\d{4}-/ })).toBeVisible();
    await expect(page.getByText('En parte')).toBeVisible();
    await expectAccessible(page);

    // La factura llega con las líneas del pedido; un número repetido se avisa en su campo.
    await page.getByRole('link', { name: 'Registrar factura' }).click();
    await expect(page.getByRole('combobox', { name: /^Proveedor/ })).toHaveValue(/Turia/);
    await expect(line.getByRole('textbox', { name: /^Precio/ })).toHaveValue(/^30/);
    const number = page.getByRole('textbox', { name: /^Número de la factura/ });
    await number.fill('2026/4602');
    await page.getByRole('button', { name: 'Guardar factura' }).click();
    await expect(number).toHaveAttribute('aria-invalid', 'true');
    await expectAccessible(page);
    await number.fill('2026/4700');
    await page.getByRole('button', { name: 'Guardar factura' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Factura 2026/4700' })).toBeVisible();
    await page.getByRole('button', { name: 'Registrar', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar pago' }).click();
    await dialog.getByRole('button', { name: 'Registrar' }).click();
    await expect(page.getByText('363,00 € pagados de 363,00 €')).toBeVisible();
    await expect(page.getByText('Pagada', { exact: true })).toBeVisible();
    await expectAccessible(page);
  });
}

test('las facturas recibidas enseñan lo vencido y una recepción se puede anular', async ({
  page,
}) => {
  await openIn(page, 'light');
  await navigateTo(page, 'Facturas recibidas');
  await expect(
    page.getByRole('row', { name: /2026\/4471.*Vencida|Vencida/ }).first(),
  ).toBeVisible();
  await expectAccessible(page);

  await navigateTo(page, 'Recepciones');
  await page.getByRole('link', { name: /^RC\d{4}-00002/ }).click();
  await page.getByRole('button', { name: 'Anular recepción' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anular recepción' }).click();
  await expect(page.getByText('Anulada', { exact: true })).toBeVisible();
  await expectAccessible(page);
});
