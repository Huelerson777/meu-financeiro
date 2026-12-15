import { expect, test } from '@playwright/test';

test.describe('cartões e fatura', () => {
  test('fatura abre inteira, troca de mês e empilha modais', async ({ page }) => {
    await page.goto('/cards');
    await page.getByRole('heading', { name: 'Roxinho' }).click();

    const invoice = page.getByRole('dialog', { name: 'Roxinho' });
    await expect(invoice).toBeVisible();

    // O modal cobre a tela toda (antes ficava cortado no topo).
    const box = await invoice.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);

    // Seletor de meses é uma lista nativa com o formato curto "Mês/aa".
    const months = invoice.getByRole('combobox', { name: 'Escolher fatura' });
    await expect(months).toBeVisible();
    const options = await months.locator('option').allTextContents();
    expect(options.length).toBeGreaterThan(1);
    expect(options[0]).toMatch(/^[A-ZÇ][a-zç]+\/\d{2}/);

    // A fatura que abre tem parcela do Notebook em aberto.
    await expect(invoice).toContainText('Notebook');

    // Pagar por cima da fatura: Esc fecha só o de cima e o foco volta.
    const payButton = invoice.getByRole('button', { name: /Pagar fatura total em aberto/ });
    await payButton.click();
    const pay = page.getByRole('dialog', { name: 'Pagar fatura total' });
    await expect(pay).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pay).toBeHidden();
    await expect(invoice).toBeVisible();
    await expect(payButton).toBeFocused();

    // Trocar de mês pela seta muda a opção escolhida na lista.
    const before = await months.inputValue();
    await invoice.getByRole('button', { name: 'Próxima fatura' }).click();
    await expect(months).not.toHaveValue(before);

    await invoice.getByRole('button', { name: 'Fechar' }).click();
    await expect(invoice).toBeHidden();
  });
});
