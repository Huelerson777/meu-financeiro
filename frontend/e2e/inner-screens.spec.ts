import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

const listOf = (res: any) => (Array.isArray(res) ? res : res.items ?? res.accounts ?? []);

test('carteira: trocar de cartão atualiza os dados e o ciclo da fatura', async ({ page }) => {
  const token = (await login())!;
  // fecha amanhã e fecha hoje: o segundo sempre dá mais prazo para uma compra de hoje
  const today = new Date().getDate();
  const soon = Math.min(today + 1, 31);
  const a = await call('POST', '/cards', { name: 'Carteira Curto', limitAmount: 1000, closingDay: soon, dueDay: soon }, token);
  const b = await call('POST', '/cards', { name: 'Carteira Longo', limitAmount: 2000, closingDay: today, dueDay: Math.max(1, today - 1) }, token);
  try {
    await page.goto('/cards');
    const picker = page.getByRole('group', { name: 'Escolher cartão' });
    await picker.getByRole('button', { name: /Carteira Curto/ }).click();
    const card = page.getByRole('region', { name: 'Cartão Carteira Curto' });
    await expect(card).toContainText('Nada em aberto');
    await expect(card).toContainText('Limite de R$');

    const cycle = page.getByRole('region', { name: 'Ciclo da fatura' });
    await expect(cycle).toContainText('Comprando hoje, você paga em');
    await cycle.getByRole('button', { name: 'Carteira Longo' }).click();
    await expect(page.getByRole('region', { name: 'Cartão Carteira Longo' })).toBeVisible();
    await expect(cycle).toContainText('Hoje este é o cartão que dá mais prazo.');

    await page.getByRole('button', { name: 'Ver fatura' }).click();
    await expect(page.getByRole('dialog', { name: 'Carteira Longo' })).toBeVisible();
  } finally {
    await call('DELETE', `/cards/${a.id}`, undefined, token);
    await call('DELETE', `/cards/${b.id}`, undefined, token);
  }
});

test('contas: a transferência do mês aparece em texto', async ({ page }) => {
  const token = (await login())!;
  const from = await call('POST', '/accounts', { name: 'Tanque A', type: 'CHECKING', initialBalance: 500 }, token);
  const to = await call('POST', '/accounts', { name: 'Tanque B', type: 'SAVINGS', initialBalance: 100 }, token);
  await call('POST', '/accounts/transfer', { fromAccountId: from.id, toAccountId: to.id, amount: 123.45 }, token);
  try {
    await page.goto('/accounts');
    await expect(page.getByText(/Tanque A para Tanque B/)).toContainText('123,45');
  } finally {
    const moves = listOf(await call('GET', '/transactions?type=TRANSFER&limit=100', undefined, token));
    const move = moves.find((t: any) => t.accountId === from.id);
    await call('DELETE', `/accounts/transfer/${move.transfer.id}`, undefined, token);
    await call('DELETE', `/accounts/${from.id}`, undefined, token);
    await call('DELETE', `/accounts/${to.id}`, undefined, token);
  }
});

test('recorrentes: percorre as próximas contas pela ordem do vencimento', async ({ page }) => {
  const token = (await login())!;
  const today = new Date().getDate();
  const bill = (description: string, dueDay: number) => call('POST', '/recurring-bills', { description, defaultAmount: 80, dueDay }, token);
  const first = await bill('Órbita hoje', today);
  const second = await bill('Órbita depois', today > 1 ? today - 1 : 28);
  try {
    await page.goto('/recurring-bills');
    const next = page.getByRole('region', { name: 'Próximas contas fixas' });
    const text = next.locator('[aria-live]');
    await expect(text).toContainText('Órbita hoje vence hoje');
    await next.getByRole('button', { name: 'Próxima conta' }).click();
    await expect(text).not.toContainText('Órbita hoje');
    await next.getByRole('button', { name: 'Conta anterior' }).click();
    await expect(text).toContainText('Órbita hoje');
  } finally {
    await call('DELETE', `/recurring-bills/${first.id}`, undefined, token);
    await call('DELETE', `/recurring-bills/${second.id}`, undefined, token);
  }
});
