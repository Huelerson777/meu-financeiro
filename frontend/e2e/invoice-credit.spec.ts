import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

test('fatura com estorno: pagar e desfazer mexe só no que saiu da conta', async ({ page }) => {
  const token = (await login())!;
  const nubank = async () => {
    const res = await call('GET', '/accounts', undefined, token);
    return (Array.isArray(res) ? res : res.accounts ?? res.items).find((a: any) => a.name === 'Nubank');
  };
  const account = await nubank();
  const balance = async () => Number((await nubank()).currentBalance);
  const before = await balance();

  const card = await call('POST', '/cards', { name: 'Azulão', limitAmount: 5000, closingDay: 3, dueDay: 10, paymentAccountId: account.id }, token);
  const purchaseDate = new Date().toISOString().slice(0, 10);
  for (const [description, totalAmount] of [['Tênis', 100], ['Mala', 200]]) {
    await call('POST', `/cards/${card.id}/purchases`, { description, totalAmount, installmentsCount: 1, purchaseDate }, token);
  }
  await call('POST', `/cards/${card.id}/credits`, { description: 'Devolução', amount: 100, date: purchaseDate }, token);

  await page.goto('/cards');
  await page.getByRole('heading', { name: 'Azulão' }).click();
  const invoice = page.getByRole('dialog', { name: 'Azulão' });
  await invoice.getByRole('button', { name: /Pagar fatura total em aberto \(R\$\s*200,00\)/ }).click();
  await page.getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(invoice.getByText('Quitada', { exact: true })).toBeVisible();
  expect(await balance()).toBeCloseTo(before - 200, 2);

  // O estorno já abateu o pagamento: não dá para excluir antes de desfazer.
  await invoice.getByRole('button', { name: 'Excluir este crédito' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/já abateu uma fatura paga/)).toBeVisible();

  for (const left of [1, 0]) {
    await invoice.getByRole('button', { name: 'Desfazer pagamento' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
    await expect(invoice.getByRole('button', { name: 'Desfazer pagamento' })).toHaveCount(left);
  }
  expect(await balance()).toBeCloseTo(before, 2);
  await expect(invoice.getByRole('button', { name: /Pagar fatura total em aberto \(R\$\s*200,00\)/ })).toBeVisible();

  await call('DELETE', `/cards/${card.id}`, undefined, token); // fora do caminho dos outros testes
});
