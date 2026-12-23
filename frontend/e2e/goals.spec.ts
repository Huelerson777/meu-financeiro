import { expect, test } from '@playwright/test';

test('cria uma meta e ela aparece na lista', async ({ page }) => {
  const name = `Bicicleta ${Date.now()}`;
  await page.goto('/goals');
  await expect(page.getByText('Viagem', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Nova meta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nova Meta' });
  await dialog.getByLabel('Nome da meta').fill(name);
  await dialog.getByLabel(/Valor alvo/).fill('2500');
  await dialog.getByRole('button', { name: 'Criar Meta' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('heading', { name })).toBeVisible();
});
