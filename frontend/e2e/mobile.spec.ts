import { expect, test } from '@playwright/test';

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
