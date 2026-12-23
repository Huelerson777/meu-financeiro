import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

// O voo e o fundo que reage a lançamentos. A cena 3D em si não é testada aqui:
// o que importa é que os números, os controles e o aviso funcionem.
let token: string;
const created: string[] = [];

test.beforeAll(async () => {
  token = (await login())!;
  const res = await call('GET', '/accounts', undefined, token);
  const account = (Array.isArray(res) ? res : res.accounts ?? res.items)[0];
  const tx = await call('POST', '/transactions', { accountId: account.id, type: 'INCOME', description: 'Teste do voo', amount: 300, date: new Date().toISOString(), status: 'PAID' }, token);
  created.push(tx.id);
});

test.afterAll(async () => {
  for (const id of created) await call('DELETE', `/transactions/${id}`, undefined, token);
});

test('voo pelo ano: abre, vai até a vista do ano e devolve o foco ao fechar', async ({ page }) => {
  await page.goto('/dashboard');
  const button = page.getByRole('button', { name: /^Voar pelo ano/ });
  await button.click();
  const flight = page.getByRole('dialog', { name: /^Voo pelo ano/ });
  await expect(flight.getByText('Entrou', { exact: true })).toBeVisible();

  await flight.getByRole('button', { name: 'O ano inteiro' }).click();
  await expect(flight.getByText('O ano até aqui')).toBeVisible();
  await expect(flight.getByRole('button', { name: 'Voar de novo' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(flight.getByText('O ano até aqui')).toBeHidden();

  // com o voo aberto, a página de trás não rola
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 600);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.keyboard.press('Escape');
  await expect(flight).toBeHidden();
  await expect(button).toBeFocused();
});

test('com as animações pausadas, o voo espera a pessoa avançar', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('poupay:motion', JSON.stringify({ state: { mode: 'reduced' }, version: 0 }));
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Voar pelo ano/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Continuar o voo' })).toBeVisible();
});

test('salvar um lançamento avisa o fundo; sair do Início não dá erro', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seenPulses: seen });
    window.addEventListener('poupay:money', (e) => seen.push((e as CustomEvent<string>).detail));
  });
  await page.goto('/dashboard');
  await expect(page.locator('main canvas').first()).toBeAttached();
  await page.getByRole('link', { name: 'Transações', exact: true }).first().click();

  const description = `Pulso e2e ${Date.now()}`;
  await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
  await dialog.locator('#tx-amount').fill('12.00');
  await dialog.getByLabel('Descrição').fill(description);
  await dialog.getByRole('button', { name: 'Nubank', exact: true }).click();
  await dialog.getByRole('button', { name: 'Lançar', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { seenPulses: string[] }).seenPulses)).toEqual(['out']);

  // as moedas passam na frente do conteúdo, mas não seguram o clique
  const row = page.getByRole('listitem').filter({ hasText: description });
  await row.getByRole('button', { name: `Excluir ${description}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(row).toBeHidden();
  expect(errors).toEqual([]);
});
