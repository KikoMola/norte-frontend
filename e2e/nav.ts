import { type Page, expect } from '@playwright/test';

/**
 * Navega con el menú principal como lo haría un usuario: en escritorio está siempre a la vista; en el móvil se abre
 * antes el cajón con «Abrir el menú», que se cierra solo al navegar.
 */
export async function navigateTo(page: Page, label: string): Promise<void> {
  // Por el ancho y no por si el botón ya se ve: al arrancar la app aún no está pintado.
  if ((page.viewportSize()?.width ?? 1280) <= 900) {
    // Tras la navegación en curso: al terminar, el cajón se cierra solo.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('link', { name: label, exact: true })
    .last()
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Abre el cajón en el móvil, donde vive la cuenta (idioma, tema y salir); en escritorio ya está a la vista. */
export async function showAccount(page: Page): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) <= 900) {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
}
