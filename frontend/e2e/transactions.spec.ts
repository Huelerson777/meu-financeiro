import { expect, test } from '@playwright/test';

test.describe('lançamentos', () => {
  test('cria, encontra e exclui uma saída', async ({ page }) => {
    const description = `Padaria e2e ${Date.now()}`;
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Novo lançamento' }).first().click();

    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await expect(dialog).toBeVisible();
    await dialog.locator('#tx-amount').fill('23.45');
    await dialog.getByLabel('Descrição').fill(description);
    await dialog.getByRole('button', { name: 'Nubank', exact: true }).click();
    await dialog.getByRole('button', { name: 'Lançar', exact: true }).click();
    await expect(dialog).toBeHidden();

    const row = page.getByRole('listitem').filter({ hasText: description });
    await expect(row).toBeVisible();
    await expect(row).toContainText('23,45');

    await row.getByRole('button', { name: `Excluir ${description}` }).click();
    const confirm = page.getByRole('alertdialog');
    await confirm.getByRole('button', { name: 'Confirmar' }).click();
    await expect(row).toBeHidden();
  });

  test('Esc fecha o formulário sem salvar', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#tx-amount')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('sem conexão, a exclusão avisa e o lançamento continua', async ({ page }) => {
    await page.goto('/transactions');
    const row = page.getByRole('listitem').filter({ hasText: 'Farmácia' });
    await expect(row).toBeVisible();

    await page.route('**/api/transactions/**', (route) =>
      route.request().method() === 'DELETE' ? route.abort('internetdisconnected') : route.continue(),
    );
    await row.getByRole('button', { name: 'Excluir Farmácia' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();

    await expect(page.getByText('Sem conexão com o servidor. Confira sua internet e tente de novo.')).toBeVisible();
    await expect(row).toBeVisible();
  });
});
