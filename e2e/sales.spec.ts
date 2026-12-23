import { expect, test } from '@playwright/test';

import { navigateTo } from './nav';
import { THEMES, expectAccessible, openIn, pick } from './support';

/** Criterio de salida del hito 3: del presupuesto a la factura sin volver a teclear nada. */
for (const theme of THEMES) {
  test(`de presupuesto a pedido, albarán y factura en tema ${theme}`, async ({ page }) => {
    await openIn(page, theme);
    await navigateTo(page, 'Presupuestos');
    await expect(page.getByRole('row', { name: /P\d{4}-00001.*Caducado/ })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Nuevo presupuesto' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo presupuesto' })).toBeVisible();
    // La tarifa del cliente pone el precio: el azulejo le sale a 16,90 en vez de a 18,50.
    await pick(page, /^Cliente/, 'duero', /Construcciones Duero/);
    const line = page.getByRole('group', { name: 'Línea 1' });
    await line.getByRole('combobox', { name: 'Producto' }).fill('azu');
    await page.getByRole('option', { name: /Azulejo/ }).click();
    await expect(line.getByRole('textbox', { name: /^Precio/ })).toHaveValue('16,90');
    await line.getByRole('textbox', { name: /^Cantidad/ }).fill('10');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Guardar presupuesto' }).click();

    await expect(page.getByRole('heading', { level: 1, name: /^Presupuesto P/ })).toBeVisible();
    await expect(page.getByText('204,49 €')).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: /^Para|^Correo|^Destinatario/ }).fill('a@duero.test');
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('Enviado', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Aceptado por el cliente' }).click();
    await page.getByRole('link', { name: /^Ver el pedido PV/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Pedido PV/ })).toBeVisible();

    // Se entrega una parte y se factura justo eso.
    await page.getByRole('button', { name: 'Entregar' }).click();
    const quantity = dialog.getByRole('textbox', { name: /Azulejo/ });
    await quantity.fill('12');
    await dialog.getByRole('button', { name: 'Crear albarán' }).click();
    await expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await expectAccessible(page);
    await quantity.fill('4');
    await dialog.getByRole('button', { name: 'Crear albarán' }).click();
    await expect(page.getByRole('link', { name: /^A\d{4}-/ })).toBeVisible();
    await expect(page.getByText('En parte')).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('button', { name: 'Facturar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /factura/i })).toBeVisible();
    await expect(page.getByText('81,80 €').first()).toBeVisible();
  });
}

test('anular un albarán devuelve lo entregado al pedido', async ({ page }) => {
  await openIn(page, 'light');
  await navigateTo(page, 'Albaranes');
  await page.getByRole('link', { name: /^A\d{4}-00002/ }).click();
  await page.getByRole('button', { name: 'Anular albarán' }).click();
  await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Anular albarán' }).click();
  await expect(page.getByText('Anulado', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /^PV\d{4}-/ }).click();
  await expect(page.getByText('Pendiente').first()).toBeVisible();
});

test('una oportunidad da pie a un presupuesto con su cliente puesto', async ({ page }) => {
  await openIn(page, 'light', '/oportunidades?vista=tabla');
  await page.getByRole('main').getByRole('table').getByRole('link').first().click();
  await page.getByRole('link', { name: 'Crear presupuesto' }).click();
  await expect(page.getByRole('combobox', { name: /^Cliente/ })).not.toHaveValue('');
});
