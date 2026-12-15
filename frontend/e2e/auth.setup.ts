import { expect, test as setup } from '@playwright/test';
import { E2E_USER } from './support/api';

const AUTH_FILE = 'e2e/.auth/user.json';

/** Entra pela tela de login uma vez e guarda a sessão para os outros testes. */
setup('entra com o usuário de teste', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(E2E_USER.email);
  await page.getByLabel('Senha', { exact: true }).fill(E2E_USER.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  // No modo dev a primeira visita compila a página: pode levar mais de 10s.
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Teste');
  await page.context().storageState({ path: AUTH_FILE });
});
