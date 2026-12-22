import { expect, test } from '@playwright/test';

test('WhatsApp é vinculado pelo código, sem digitar o número', async ({ page }) => {
  await page.goto('/settings');
  const card = page.getByRole('region', { name: 'WhatsApp' });
  await card.getByRole('button', { name: 'Vincular WhatsApp' }).click();
  await expect(card.getByText(/^POUPAY-[A-Z2-9]{4}-[A-Z2-9]{4}$/)).toBeVisible();

  // A mensagem chegou: o servidor passa a devolver o número.
  await page.route('**/api/users/me', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    body.data.whatsappNumber = '5511999990000';
    return route.fulfill({ response, json: body });
  });
  await expect(card.getByText('+5511999990000')).toBeVisible();

  await card.getByRole('button', { name: 'Desvincular' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Continuar' }).click();
  await expect(card.getByRole('button', { name: 'Vincular WhatsApp' })).toBeVisible();
});

test.describe('confirmação do cadastro', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('envia a prova de quem fez o cadastro junto com o código', async ({ page }) => {
    await page.route('**/api/auth/register', (route) =>
      route.fulfill({ json: { success: true, data: { requiresVerification: true, email: 'nova@poupay.test', signupToken: 'prova-1' } } }),
    );
    let sent: Record<string, unknown> = {};
    await page.route('**/api/auth/verify-email', (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 400, json: { success: false, message: 'Código inválido ou expirado. Peça outro código ou refaça o cadastro.' } });
    });

    await page.goto('/register');
    await page.getByLabel('Nome').fill('Pessoa Nova');
    await page.getByLabel('E-mail').fill('nova@poupay.test');
    await page.getByLabel('Senha').fill('senha-de-teste');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await page.getByLabel('Código de verificação').fill('123456');
    await page.getByRole('button', { name: 'Verificar e-mail' }).click();

    await expect(page.getByText(/refaça o cadastro/)).toBeVisible();
    expect(sent).toEqual({ email: 'nova@poupay.test', code: '123456', signupToken: 'prova-1' });
  });

  test('em outro aparelho, pede para entrar com a senha', async ({ page }) => {
    await page.goto('/verify-email?email=nova@poupay.test');
    await expect(page.getByText(/entre com a senha que você criou/)).toBeVisible();
    await expect(page.getByLabel('Código de verificação')).toBeHidden();
  });
});
