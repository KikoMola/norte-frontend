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

/** Impuestos y formas de pago en Ajustes (paso 1.12), y la forma de pago de una empresa. */
for (const theme of ['light', 'dark'] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    });

    test('da de alta un tipo impositivo con dos tramos', async ({ page }) => {
      await page.goto('/ajustes');
      await page
        .getByRole('navigation', { name: 'Secciones de ajustes' })
        .getByRole('link', { name: 'Impuestos' })
        .click();
      await expect(page.getByRole('heading', { level: 2, name: 'Impuestos' })).toBeVisible();
      const vat = page.getByRole('table', { name: 'IVA' });
      await expect(vat.getByRole('row', { name: /IVA general.*21\s?%.*5,2\s?%/ })).toBeVisible();
      await expectNoA11yViolations(page);

      await page.getByRole('link', { name: 'Nuevo tipo' }).click();
      await page.getByRole('textbox', { name: /^Nombre/ }).fill('IVA cultural');
      await page.getByRole('textbox', { name: /^Desde/ }).fill('2020-01-01');
      await page.getByRole('textbox', { name: /^Porcentaje/ }).fill('5');
      await page.getByRole('button', { name: 'Añadir tramo' }).click();
      await page
        .getByRole('textbox', { name: /^Desde/ })
        .nth(1)
        .fill('2020-01-01');
      await page
        .getByRole('textbox', { name: /^Porcentaje/ })
        .nth(1)
        .fill('4,5');
      await page.getByRole('button', { name: 'Guardar tipo' }).click();

      // Dos tramos el mismo día: el servidor lo marca en el campo del segundo.
      await expect(page.getByText('Ya hay un tramo que empieza ese día.')).toBeVisible();
      await expectNoA11yViolations(page);
      await page
        .getByRole('textbox', { name: /^Desde/ })
        .nth(1)
        .fill('2023-01-01');
      await page.getByRole('button', { name: 'Guardar tipo' }).click();

      await expect(
        page.getByRole('status').getByText('Tipo «IVA cultural» guardado.'),
      ).toBeVisible();
      await expect(vat.getByRole('row', { name: /IVA cultural.*4,5\s?%/ })).toBeVisible();
    });

    test('crea una forma de pago en tres plazos y se la pone a una empresa', async ({ page }) => {
      await page.goto('/ajustes/formas-de-pago');
      await expect(
        page.getByRole('row', { name: /Recibo domiciliado a 30 y 60 días.*A 30 y 60 días/ }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'Nueva forma de pago' }).click();

      await page.getByRole('textbox', { name: /^Nombre/ }).fill('Pagaré 30-60-90');
      await page.getByRole('combobox', { name: /^Medio de pago/ }).click();
      await page.getByRole('option', { name: 'Otro' }).click();
      await page.getByRole('spinbutton', { name: /^Días/ }).fill('30');
      await page.getByRole('textbox', { name: /^Porcentaje/ }).fill('33,33');
      await page.getByRole('button', { name: 'Añadir vencimiento' }).click();
      await page
        .getByRole('textbox', { name: /^Porcentaje/ })
        .nth(1)
        .fill('33,33');
      await page.getByRole('button', { name: 'Añadir vencimiento' }).click();
      await page
        .getByRole('textbox', { name: /^Porcentaje/ })
        .nth(2)
        .fill('33,33');
      await expect(page.getByText('Suman 99,99 %')).toBeVisible();
      await page
        .getByRole('textbox', { name: /^Porcentaje/ })
        .nth(2)
        .fill('33,34');
      await expect(page.getByText('Suman 100 %')).toBeVisible();
      await expectNoA11yViolations(page);
      await page.getByRole('button', { name: 'Guardar forma de pago' }).click();

      await expect(
        page.getByRole('status').getByText('Forma de pago «Pagaré 30-60-90» guardada.'),
      ).toBeVisible();
      await expect(
        page.getByRole('row', { name: /Pagaré 30-60-90.*A 30, 60 y 90 días/ }),
      ).toBeVisible();

      // Sin recargar: en modo mock los datos viven en memoria mientras dura la página.
      await page
        .getByRole('navigation', { name: 'Navegación principal' })
        .getByRole('link', { name: 'Empresas' })
        .click();
      await page.getByRole('link', { name: 'Nueva empresa' }).click();
      await page.getByRole('textbox', { name: /^Razón social/ }).fill('Imprenta Ebro S.L.');
      await page.getByRole('textbox', { name: /^NIF/ }).fill('B50218874');
      await expect(page.getByRole('combobox', { name: /^Forma de pago/ })).toHaveText(
        /La por defecto \(Transferencia al contado\)/,
      );
      await page.getByRole('combobox', { name: /^Forma de pago/ }).click();
      await page.getByRole('option', { name: 'Pagaré 30-60-90' }).click();
      await page.getByRole('button', { name: 'Guardar empresa' }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Imprenta Ebro S.L.' }),
      ).toBeVisible();
    });
  });
}
