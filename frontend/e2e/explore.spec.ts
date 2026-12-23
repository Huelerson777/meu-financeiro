import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

// Busca rápida, "E se", universo de gastos e cofres das metas. As cenas 3D em si
// não são testadas: o que importa é que números e controles funcionem.
let token: string;
let expenseId: string;
let goalId: string;

test.beforeAll(async () => {
  token = (await login())!;
  const accounts = await call('GET', '/accounts', undefined, token);
  const account = (Array.isArray(accounts) ? accounts : accounts.accounts ?? accounts.items)[0];
  const cats = await call('GET', '/categories', undefined, token);
  const category = (Array.isArray(cats) ? cats : cats.items).find((c: { name: string }) => /lazer/i.test(c.name)) ?? (Array.isArray(cats) ? cats : cats.items)[0];
  const tx = await call('POST', '/transactions', { accountId: account.id, categoryId: category.id, type: 'EXPENSE', description: 'Teste do universo', amount: 150, date: new Date().toISOString(), status: 'PAID' }, token);
  expenseId = tx.id;
  goalId = (await call('POST', '/goals', { name: 'Meta do cofre', targetAmount: 100, currentAmount: 60 }, token)).id;
});

test.afterAll(async () => {
  await call('DELETE', `/transactions/${expenseId}`, undefined, token);
  await call('DELETE', `/goals/${goalId}`, undefined, token);
});

test.describe('busca rápida (Ctrl+K)', () => {
  test('uma frase abre o lançamento preenchido', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: /Escreva um lançamento/ }).fill('recebi 1.250,90 de freela ontem');
    await expect(page.getByRole('option', { selected: true })).toContainText('Freela · ontem');
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await expect(dialog.locator('#tx-amount')).toHaveValue('1250.90');
    await expect(dialog.getByRole('textbox', { name: 'Descrição' })).toHaveValue('Freela');
    await expect(page).toHaveURL(/\/transactions$/); // nada do que foi escrito vai para o endereço

    // com o formulário aberto, o atalho não passa por cima
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Busca rápida' })).toBeHidden();
  });

  test('leva a uma tela pelo teclado, sem precisar de acento', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('projecao');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/projection$/);
  });
});

test('"E se" recalcula o futuro e não grava nada', async ({ page }) => {
  await page.goto('/projection');
  await page.getByLabel('Entrasse mais por mês').fill('200');
  // seis meses, a partir do mês que vem: 5 × 200
  await expect(page.getByText(/R\$\s1\.000 a mais que no ritmo de hoje/)).toBeVisible();
  await page.getByLabel(/comprasse algo à vista/).fill('99999999');
  await expect(page.getByText('Essa compra deixaria o saldo negativo em qualquer mês deste período.')).toBeVisible();
  await page.getByRole('button', { name: 'Recomeçar' }).click();
  await expect(page.getByText(/Arraste os controles/)).toBeVisible();
});

test('universo de gastos: visita um planeta, Esc volta e depois fecha', async ({ page }) => {
  await page.goto('/dashboard');
  const button = page.getByRole('button', { name: 'Ver o universo de gastos' });
  await button.click();
  const universe = page.getByRole('dialog', { name: 'Universo de gastos' });
  await expect(universe.getByText('Tudo junto')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(universe.getByRole('button', { name: 'Ver lançamentos' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(universe.getByText('Tudo junto')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(universe).toBeHidden();
  await expect(button).toBeFocused();

  // o caminho até os lançamentos da categoria
  await button.click();
  await page.keyboard.press('ArrowRight');
  await universe.getByRole('button', { name: 'Ver lançamentos' }).click();
  await expect(page).toHaveURL(/\/transactions\?categoryId=/);
});

test('guardar o que faltava conclui a meta', async ({ page }) => {
  await page.goto('/goals');
  const card = page.locator('div.group').filter({ has: page.getByRole('heading', { name: 'Meta do cofre' }) });
  await card.getByRole('button', { name: 'Guardar' }).click();
  await page.getByLabel('Valor (R$)').fill('40');
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByText('Meta "Meta do cofre" concluída. Parabéns!')).toBeVisible();
  await expect(card.getByText('Meta concluída.')).toBeVisible();
});
