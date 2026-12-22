import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

test.describe('celular', () => {
  test('barra inferior navega e o formulário abre como folha na base', async ({ page }) => {
    await page.goto('/dashboard');
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    await nav.getByRole('link', { name: 'Transações' }).click();
    await expect(page).toHaveURL(/\/transactions/);

    await nav.getByRole('link', { name: 'Novo lançamento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await expect(dialog).toBeVisible();

    // Folha: encosta na base e ocupa a largura toda.
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const vp = page.viewportSize()!;
        return box ? Math.round(box.y + box.height) === vp.height && Math.round(box.width) === vp.width : false;
      })
      .toBe(true);

    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(dialog).toBeHidden();
  });

  test('"Pular mês" existe no celular e o fundo 3D não', async ({ page }) => {
    const token = (await login())!;
    const description = `Futebol ${Date.now()}`;
    const bill = await call(
      'POST',
      '/recurring-bills',
      { description, defaultAmount: 50, dueDay: new Date().getDate() },
      token,
    );
    await call('POST', '/recurring-bills/sync', {}, token);

    await page.goto('/dashboard');
    const row = page.locator('#para-fazer-agora').getByRole('listitem').filter({ hasText: description });
    await row.getByRole('button', { name: 'Pular mês' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /Continuar|Confirmar/ }).click();
    await expect(page.getByText('Conta pulada neste mês.')).toBeVisible();
    await expect(row).toBeHidden();
    await expect(page.locator('.fixed.-z-10 canvas')).toHaveCount(0);

    await call('DELETE', `/recurring-bills/${bill.id}`, undefined, token);
  });

  test('textos legíveis: nada abaixo de 12px no Início', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
    const tiny = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('[aria-hidden="true"], svg, canvas')) continue;
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!hasText || !(el as HTMLElement).offsetParent) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 12) out.push(`${el.textContent!.trim().slice(0, 20)} (${size}px)`);
      }
      return out;
    });
    // O selo de contagem do sino ("9+") é a única exceção aceita.
    expect(tiny.filter((t) => !/^\d+\+?\s/.test(t))).toEqual([]);
  });
});
