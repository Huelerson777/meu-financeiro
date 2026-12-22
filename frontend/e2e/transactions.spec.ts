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

  test('fechar com algo digitado pergunta antes de descartar', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await dialog.locator('#tx-amount').fill('12.30');

    // Toque fora não fecha.
    await page.mouse.click(5, 5);
    await expect(dialog).toBeVisible();

    // Esc pergunta; cancelar mantém o que foi digitado.
    await page.keyboard.press('Escape');
    const confirm = page.getByRole('alertdialog', { name: 'Descartar este lançamento?' });
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirm).toBeHidden();
    await expect(dialog.locator('#tx-amount')).toHaveValue('12.30');

    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await confirm.getByRole('button', { name: 'Confirmar' }).click();
    await expect(dialog).toBeHidden();
  });

  test('a conta escolhida continua marcada quando a sincronização termina depois', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/recurring-bills/sync', async (route) => {
      await held;
      // A tela só busca de novo quando a sincronização gerou alguma coisa.
      await route.fulfill({ json: { data: { generated: 1 } } });
    });
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });

    // A padrão é a primeira da lista; escolhe a outra.
    const reserva = dialog.getByRole('button', { name: 'Reserva', exact: true });
    const nubank = dialog.getByRole('button', { name: 'Nubank', exact: true });
    await expect(nubank).toBeVisible();
    const other = (await nubank.getAttribute('aria-pressed')) === 'true' ? reserva : nubank;
    await other.click();
    await expect(other).toHaveAttribute('aria-pressed', 'true');

    const refetched = page.waitForResponse((r) => /\/accounts(\?|$)/.test(r.url()) && r.request().method() === 'GET');
    release();
    await refetched;
    await page.waitForTimeout(500);
    await expect(other).toHaveAttribute('aria-pressed', 'true');
  });

  test('transferência nova usa a data escolhida', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await dialog.getByRole('radiogroup', { name: 'Tipo de lançamento' }).getByText('Transferência').click();
    await dialog.locator('#tx-amount').fill('10');
    await dialog.getByRole('button', { name: 'Nubank', exact: true }).first().click();
    await dialog.getByRole('button', { name: 'Reserva', exact: true }).last().click();
    await dialog.getByLabel('Data', { exact: true }).fill('2026-01-15');

    const saved = page.waitForResponse((r) => r.url().endsWith('/accounts/transfer') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Transferir', exact: true }).click();
    const body = await (await saved).json();
    expect((body.data ?? body).date).toContain('2026-01-15');
    await expect(dialog).toBeHidden();
  });
});
