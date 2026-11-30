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

/** Catálogo de productos y servicios (paso 1.11). */
for (const theme of ['light', 'dark'] as const) {
  test(`da de alta, busca y archiva productos en tema ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('norte.theme', t), theme);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Productos' })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Productos y servicios' }),
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: /HOR-01.*Hora de taller.*Hora.*45,00\s€.*IVA general/ }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('searchbox', { name: 'Buscar productos' }).fill('azu');
    await expect(page.getByRole('row')).toHaveCount(2);
    await page.getByRole('searchbox', { name: 'Buscar productos' }).press('Escape');

    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('combobox', { name: /^IVA/ })).toHaveText(/IVA general \(21\s%\)/);
    await page.getByRole('combobox', { name: /^Tipo/ }).click();
    await page.getByRole('option', { name: 'Servicio' }).click();
    // Referencia que ya existe (sin distinguir mayúsculas): el 409 aparece en su campo.
    await page.getByRole('textbox', { name: /^Referencia/ }).fill('hor-01');
    await page.getByRole('textbox', { name: /^Nombre/ }).fill('Desplazamiento');
    await page.getByRole('textbox', { name: /^Descripción/ }).fill('Ida y vuelta al cliente.');
    await page.getByRole('textbox', { name: /^Precio unitario/ }).fill('0,45');
    await page.getByRole('combobox', { name: /^Unidad/ }).click();
    await page.getByRole('option', { name: 'Kilómetro' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Guardar producto' }).click();
    await expect(page.getByText('Ya hay un producto con esa referencia.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Referencia/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expectNoA11yViolations(page);

    await page.getByRole('textbox', { name: /^Referencia/ }).fill('desp-km');
    await page.getByRole('button', { name: 'Guardar producto' }).click();
    await expect(
      page.getByRole('status').getByText('Producto «Desplazamiento» guardado.'),
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: /DESP-KM.*Desplazamiento.*Kilómetro.*0,45\s€/ }),
    ).toBeVisible();

    // Archivar lo saca del listado de activos y aparece en el de archivados.
    await page.getByRole('link', { name: 'Desplazamiento' }).click();
    await page.getByRole('checkbox', { name: /^Archivado/ }).click();
    await page.getByRole('button', { name: 'Guardar producto' }).click();
    await expect(page.getByRole('link', { name: 'Desplazamiento' })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Mostrar' }).click();
    await page.getByRole('option', { name: 'Archivados' }).click();
    await expect(page.getByRole('row', { name: /Desplazamiento.*Archivado/ })).toBeVisible();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
}
