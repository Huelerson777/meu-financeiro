import { expect, test, type Page } from '@playwright/test';

const offline = (page: Page, url: string) =>
  page.route(url, (route) => (route.request().method() === 'GET' ? route.abort('internetdisconnected') : route.continue()));

test.describe('sem conexão, a tela avisa em vez de mostrar vazio', () => {
  test('Início não diz que está tudo em dia e volta com "Tentar de novo"', async ({ page }) => {
    await offline(page, '**/api/dashboard/**');
    await page.goto('/dashboard');

    await expect(page.getByText('Não deu para carregar o seu mês')).toBeVisible();
    await expect(page.getByText('Não deu para carregar suas contas em aberto')).toBeVisible();
    await expect(page.getByText('Tudo em dia neste mês.')).toBeHidden();
    await expect(page.getByText('Nada lançado neste mês ainda.')).toBeHidden();

    await page.unroute('**/api/dashboard/**');
    await page.getByRole('button', { name: 'Tentar de novo' }).first().click();
    await expect(page.getByText('Para fazer agora')).toBeVisible();
    await expect(page.getByText('Não deu para carregar o seu mês')).toBeHidden();
  });

  for (const { path, api, what, empty } of [
    { path: '/transactions', api: '**/api/transactions?**', what: 'seus lançamentos', empty: 'Nenhum lançamento neste período' },
    { path: '/cards', api: '**/api/cards', what: 'seus cartões', empty: 'Nenhum cartão cadastrado' },
    { path: '/accounts', api: '**/api/accounts', what: 'suas contas', empty: 'Nenhuma conta ainda' },
    { path: '/goals', api: '**/api/goals', what: 'suas metas', empty: 'Nenhuma meta cadastrada' },
    { path: '/recurring-bills', api: '**/api/recurring-bills', what: 'suas contas fixas', empty: 'Nenhuma conta fixa cadastrada ainda' },
    { path: '/investments', api: '**/api/investments/contributions**', what: 'seus investimentos', empty: 'Nenhuma conta de investimento ainda' },
    { path: '/budgets', api: '**/api/budgets?**', what: 'seu orçamento', empty: 'Nenhum orçamento em' },
  ]) {
    test(`${path} mostra o erro e se recupera`, async ({ page }) => {
      await offline(page, api);
      // A sincronização refaz a busca ao terminar; sem internet ela também falha.
      await page.route('**/api/recurring-bills/sync', (route) => route.abort('internetdisconnected'));
      await page.goto(path);
      const error = page.getByText(`Não deu para carregar ${what}`);
      await expect(error).toBeVisible();
      await expect(page.getByText(empty)).toBeHidden();

      await page.unroute(api);
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(error).toBeHidden();
    });
  }
});

test('conta em aberto do mês passado continua em "Para fazer agora"', async ({ page }) => {
  await page.goto('/dashboard');
  const todo = page.locator('#para-fazer-agora');
  // Notebook comprado há dois meses: a 1ª parcela venceu no mês passado.
  await expect(todo.getByRole('listitem').filter({ hasText: 'Notebook (parcela 1/10)' })).toContainText('Atrasada');
});

test('pagar uma parcela libera o limite e editar a compra não desfaz o pagamento', async ({ page }) => {
  await page.goto('/cards');
  await expect(page.getByLabel('60% do limite usado')).toBeVisible(); // 4.800 de 8.000

  await page.getByRole('heading', { name: 'Roxinho' }).click();
  const invoice = page.getByRole('dialog', { name: 'Roxinho' });
  await invoice.getByRole('button', { name: 'Selecionar para pagar' }).first().click();
  await invoice.getByRole('button', { name: /^Pagar/ }).first().click();
  await page.getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(invoice.getByText(/Pago com Nubank/)).toBeVisible();
  await expect(page.getByLabel('54% do limite usado')).toBeAttached(); // 4.320 de 8.000

  await invoice.getByRole('button', { name: 'Editar todas as parcelas desta compra' }).first().click();
  const edit = page.getByRole('dialog', { name: 'Editar compra' });
  await expect(edit.getByText('A parcela já paga não muda.')).toBeVisible();
  await edit.getByLabel('Descrição').fill('Notebook novo');
  await edit.locator('form').getByRole('button', { name: /Salvar/ }).click();
  await expect(edit).toBeHidden();

  await expect(invoice.getByText('Notebook novo')).toBeVisible();
  await expect(invoice.getByText(/Pago com Nubank/)).toBeVisible();

  // Devolve os dados como estavam para os outros testes.
  await invoice.getByRole('button', { name: 'Desfazer pagamento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(invoice.getByText(/Pago com Nubank/)).toBeHidden();
  await expect(page.getByLabel('60% do limite usado')).toBeAttached();
});
