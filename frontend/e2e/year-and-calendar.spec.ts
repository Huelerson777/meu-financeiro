import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

// Retrospectiva, calendário e parcelas. As cenas 3D em si não são testadas: o
// que importa é que textos, números e controles funcionem.
const now = new Date();
// em janeiro a retrospectiva é a do ano que acabou
const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
let token: string;
let ids: string[] = [];

test.beforeAll(async () => {
  token = (await login())!;
  const accounts = await call('GET', '/accounts', undefined, token);
  const account = (Array.isArray(accounts) ? accounts : accounts.accounts ?? accounts.items)[0];
  const add = (description: string, amount: number, date: Date) =>
    call('POST', '/transactions', { accountId: account.id, type: 'EXPENSE', description, amount, date: date.toISOString(), status: 'PAID' }, token);
  ids = [(await add('Pastel da feira', 23.5, today)).id];
  if (year !== now.getFullYear()) ids.push((await add('Fim de ano', 50, new Date(year, 11, 15, 12))).id);
});

test.afterAll(async () => {
  for (const id of ids) await call('DELETE', `/transactions/${id}`, undefined, token);
});

test('retrospectiva: avança, pausa, baixa a imagem e fecha', async ({ page }) => {
  await page.goto('/summary');
  const open = page.getByRole('button', { name: new RegExp(`Sua retrospectiva de ${year}`) });
  await open.click();
  const show = page.getByRole('dialog', { name: `Retrospectiva de ${year}` });
  await expect(show.getByRole('heading', { name: `Seu ${year} em números` })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(show.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(show.getByRole('heading', { name: /Entraram .* e saíram/ })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(show.getByRole('heading', { name: `Seu ${year} em números` })).toBeVisible();

  await show.getByRole('button', { name: 'Compartilhar' }).first().click();
  await expect(show.getByRole('img', { name: /só com porcentagens/ })).toBeVisible(); // valores só se a pessoa pedir
  await show.getByLabel('Mostrar os valores em reais').check();
  await expect(show.getByRole('img', { name: /com valores em reais/ })).toBeVisible();
  const download = page.waitForEvent('download');
  await show.getByRole('button', { name: 'Baixar imagem' }).click();
  expect((await download).suggestedFilename()).toBe(`retrospectiva-${year}.png`);

  await page.keyboard.press('Escape');
  await expect(show).toBeHidden();
  await expect(open).toBeFocused();
});

test('retrospectiva abre pela busca rápida', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('retrospectiva');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: `Retrospectiva de ${year}` })).toBeVisible();
});

test('calendário: mostra o dia, anda pelo teclado e lança na data escolhida', async ({ page }) => {
  await page.goto('/calendar');
  const days = page.getByRole('group', { name: 'Dias do mês' });
  await expect(days.getByRole('button', { name: new RegExp(`^Dia ${now.getDate()}, hoje, saiu`) })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Pastel da feira')).toBeVisible();

  // um dia para o lado, sem sair do mês
  const next = now.getDate() > 1 ? now.getDate() - 1 : 2;
  await days.getByRole('button', { pressed: true }).focus();
  await page.keyboard.press(now.getDate() > 1 ? 'ArrowLeft' : 'ArrowRight');
  await expect(days.getByRole('button', { name: new RegExp(`^Dia ${next},`) })).toBeFocused();
  await expect(page.getByRole('heading', { name: new RegExp(`^Dia ${next}`) })).toBeVisible();

  await page.getByRole('button', { name: 'Lançar neste dia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(next).padStart(2, '0')}`;
  await expect(dialog.locator('input[type="date"]').first()).toHaveValue(iso);
  await expect(dialog.locator('#tx-amount')).toHaveValue('');
});

test('cartões: diz quando as parcelas acabam', async ({ page }) => {
  await page.goto('/cards');
  await expect(page.getByText('Quando as parcelas acabam')).toBeVisible();
  await expect(page.getByText(/passam a sobrar/)).toBeVisible();
  await expect(page.getByText(/Faltam? \d+ parcelas? de 10, a última em/)).toBeVisible();
});
