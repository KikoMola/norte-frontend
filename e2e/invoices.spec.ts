import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/** WCAG 2.1 A y AA, como exige la definición de hecho. */
async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Espera a que terminen las animaciones de entrada y salida de las capas flotantes. */
async function settle(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
}

async function pickProduct(page: Page, line: number, query: string, name: string) {
  const product = page.getByRole('group', { name: `Línea ${line}` }).getByRole('combobox', {
    name: 'Producto',
  });
  await product.fill(query);
  await page.getByRole('option', { name: new RegExp(name) }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/**
 * Criterio de salida del hito 1 (pasos 1.18 a 1.21) sobre la API simulada: factura con dos productos, emitir, enviar
 * por correo y cobrar; el inicio refleja lo facturado. Con el stack real lo cubre e2e-real/invoice-flow.
 */
for (const theme of ['light', 'dark'] as const) {
  test(`crea, emite, envía y cobra una factura en tema ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Facturas' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Facturas' })).toBeVisible();
    await expect(page.getByText('Todavía no hay facturas')).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Nueva factura' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nueva factura' })).toBeVisible();

    // Cliente con el combobox: se escribe, se elige.
    await page.getByRole('combobox', { name: /^Cliente/ }).fill('acme');
    await page.getByRole('option', { name: /Acme Ibérica/ }).click();
    await expect(page.getByRole('combobox', { name: /^Cliente/ })).toHaveValue('Acme Ibérica S.L.');

    // Fecha escrita a mano: se normaliza a dd/mm/aaaa.
    const date = page.getByRole('textbox', { name: /^Fecha de emisión/ });
    await date.fill('1-12-26');
    await date.blur();
    await expect(date).toHaveValue('01/12/2026');

    // Dos líneas rellenadas desde el catálogo.
    await pickProduct(page, 1, 'hor', 'Hora de taller');
    await expect(
      page
        .getByRole('group', { name: 'Línea 1' })
        .getByRole('textbox', { name: /^Precio unitario/ }),
    ).toHaveValue('45,00');
    await page
      .getByRole('group', { name: 'Línea 1' })
      .getByRole('textbox', { name: /^Cantidad/ })
      .fill('8');
    await page.getByRole('button', { name: 'Añadir línea' }).click();
    await pickProduct(page, 2, 'azu', 'Azulejo');
    await page
      .getByRole('group', { name: 'Línea 2' })
      .getByRole('textbox', { name: /^Cantidad/ })
      .fill('10,5');
    await expectNoA11yViolations(page);

    // 8 × 45 + 10,5 × 18,50 = 554,25; IVA 21 % = 116,39; total 670,64.
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await expect(page.getByRole('status').getByText('Borrador guardado')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Borrador de factura' }),
    ).toBeVisible();
    await expect(page.getByText(/IVA 21\s%\ss\/\s554,25\s€/)).toBeVisible();
    await expect(page.getByText(/670,64\s€/)).toBeVisible();

    await page.getByRole('button', { name: 'Emitir factura' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Factura F2026-00001' }),
    ).toBeVisible();
    await expect(page.getByText('Pendiente', { exact: true }).first()).toBeVisible();
    await expectNoA11yViolations(page);

    // Enviar: el diálogo propone el correo del cliente.
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    const send = page.getByRole('dialog', { name: 'Enviar la factura F2026-00001' });
    await expect(send.getByRole('textbox', { name: /^Para/ })).toHaveValue('facturas@acme.test');
    await settle(page);
    await expectNoA11yViolations(page);
    await send.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('status').getByText('Factura F2026-00001 enviada')).toBeVisible();
    await expect(page.getByText('Enviada a facturas@acme.test')).toBeVisible();

    // Cobrar: propone lo pendiente.
    await page.getByRole('button', { name: 'Registrar cobro' }).click();
    const payment = page.getByRole('dialog', { name: 'Registrar cobro' });
    await expect(payment.getByRole('textbox', { name: /^Importe/ })).toHaveValue('670,64');
    await settle(page);
    await expectNoA11yViolations(page);
    await payment.getByRole('button', { name: 'Registrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Cobrada', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar cobro' })).toHaveCount(0);
    await settle(page);
    await expectNoA11yViolations(page);

    // El listado y el inicio lo reflejan.
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Facturas' })
      .click();
    await expect(
      page.getByRole('row', { name: /F2026-00001.*Acme Ibérica.*670,64\s€.*Cobrada/ }),
    ).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Inicio', exact: true })
      .last()
      .click();
    await expect(page.getByText('Pendiente de cobro')).toBeVisible();
    await expectNoA11yViolations(page);
  });
}
