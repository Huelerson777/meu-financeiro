import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

const today = () => new Date().toLocaleDateString('sv-SE');
const first = (list: any, match: (x: any) => boolean) => (Array.isArray(list) ? list : list.items).find(match);

async function api() {
  const token = (await login())!;
  return (method: string, url: string, body?: unknown) => call(method, url, body, token);
}

test('tirar a categoria de um lançamento salva e avisa', async ({ page }) => {
  const send = await api();
  const nubank = first(await send('GET', '/accounts'), (a) => a.name === 'Nubank');
  const category = first(await send('GET', '/categories'), () => true);
  const description = `Sem categoria ${Date.now()}`;
  const tx = await send('POST', '/transactions', {
    accountId: nubank.id, categoryId: category.id, type: 'EXPENSE', description, amount: 9.9, date: today(),
  });

  await page.goto('/transactions');
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: description });
  await expect(row).toContainText(category.name);
  await row.getByTitle('Editar').click();
  const dialog = page.getByRole('dialog', { name: 'Editar lançamento' });
  await dialog.getByRole('button', { name: category.name, exact: true }).click();
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();

  await expect(page.getByText('Alterações salvas.')).toBeVisible();
  await expect(row).not.toContainText(category.name);
  await send('DELETE', `/transactions/${tx.id}`);
});

test('tirar o prazo de uma meta salva', async ({ page }) => {
  const send = await api();
  const name = `Com prazo ${Date.now()}`;
  const goal = await send('POST', '/goals', { name, targetAmount: 1000, deadline: '2030-06-30' });

  await page.goto('/goals');
  await page.getByRole('button', { name: `Editar ${name}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type="date"]').fill('');
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog).toBeHidden();

  expect(first(await send('GET', '/goals'), (g) => g.id === goal.id).deadline).toBeNull();
  await send('DELETE', `/goals/${goal.id}`);
});

test('conta fixa aceita apagar categoria, conta e valor', async () => {
  const send = await api();
  const nubank = first(await send('GET', '/accounts'), (a) => a.name === 'Nubank');
  const category = first(await send('GET', '/categories'), () => true);
  const bill = await send('POST', '/recurring-bills', {
    description: 'Internet e2e', categoryId: category.id, accountId: nubank.id, defaultAmount: 100, dueDay: 10,
  });
  const saved = await send('PATCH', `/recurring-bills/${bill.id}`, { categoryId: null, accountId: null, defaultAmount: null });
  expect([saved.categoryId, saved.accountId, saved.defaultAmount]).toEqual([null, null, null]);
  await send('DELETE', `/recurring-bills/${bill.id}`);
});

test('sem conta cadastrada, cria a conta dentro do próprio lançamento', async ({ page }) => {
  const send = await api();
  const accountName = `Carteira ${Date.now()}`;
  const description = `Primeiro ${Date.now()}`;
  // Como se o usuário de teste ainda não tivesse conta nenhuma.
  await page.route('**/api/accounts', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.data.items = json.data.items.filter((a: any) => a.name === accountName);
    await route.fulfill({ response, json });
  });

  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
  await dialog.locator('#tx-amount').fill('15');
  await dialog.getByLabel('Descrição').fill(description);
  await dialog.getByLabel('Nome da conta').fill(accountName);
  await dialog.getByLabel('Saldo antes deste lançamento').fill('100');
  // Enter cria a conta; não envia o lançamento.
  await page.keyboard.press('Enter');

  await expect(dialog.getByRole('button', { name: accountName })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('#tx-amount')).toHaveValue('15');
  await dialog.getByRole('button', { name: 'Lançar', exact: true }).click();
  await expect(page.getByText('Lançamento salvo.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: description })).toContainText(accountName);

  const account = first(await send('GET', '/accounts'), (a) => a.name === accountName);
  expect(Number(account.currentBalance)).toBe(85);
  const tx = first(await send('GET', '/transactions'), (t) => t.description === description);
  await send('DELETE', `/transactions/${tx.id}`);
  await send('DELETE', `/accounts/${account.id}`);
});

test('o tema de Configurações vale na hora e continua depois de recarregar', async ({ page }) => {
  await page.goto('/settings');
  const theme = page.getByRole('radiogroup', { name: 'Tema' });
  await theme.getByText('Escuro').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await theme.getByText('Claro').click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await expect(page.getByText('Moeda', { exact: true })).toHaveCount(0);
});

test('voltar a uma tela mostra na hora o que já tinha carregado', async ({ page }) => {
  await page.goto('/goals');
  await expect(page.getByText('Viagem', { exact: true })).toBeVisible();
  await page.locator('aside, nav').getByRole('link', { name: 'Início' }).first().click();
  await expect(page.locator('#para-fazer-agora')).toBeVisible();

  // Servidor lento: a lista guardada aparece sem esperar a resposta.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/goals', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole('button', { name: /Planejar/ }).click();
  await page.getByRole('menuitem', { name: /^Metas/ }).click();
  await expect(page).toHaveURL(/\/goals/);
  await expect(page.getByText('Viagem', { exact: true })).toBeVisible();
  release();
});

test('submenu lateral aberto pelo mouse continua aberto no primeiro clique', async ({ page }) => {
  await page.goto('/dashboard');
  const trigger = page.getByRole('button', { name: /Planejar/ });
  const item = page.getByRole('menuitem', { name: /^Metas/ });
  await trigger.hover();
  await expect(item).toBeVisible();
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(item).toBeVisible();
  await trigger.click();
  await expect(item).toBeHidden();
});

test('Início avisa das contas atrasadas no topo', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByRole('link', { name: /contas? atrasadas?.*Ver e pagar/ }).click();
  await expect(page).toHaveURL(/#para-fazer-agora/);
  await expect(page.locator('#para-fazer-agora')).toBeInViewport();
});
