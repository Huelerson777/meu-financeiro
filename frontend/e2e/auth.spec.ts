import { expect, test } from '@playwright/test';
import { E2E_USER } from './support/api';

test.describe('login', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('senha errada mostra o motivo e não entra', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(E2E_USER.email);
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Credenciais inválidas')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('sem sessão, página interna volta para o login', async ({ page }) => {
    await page.goto('/transactions');
    await expect(page).toHaveURL(/\/login/);
  });
});
