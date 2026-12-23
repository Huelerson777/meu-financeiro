import { expect, test } from '@playwright/test';

test.describe('movimento', () => {
  test('menu de notificações entra e sai com animação', async ({ page }) => {
    await page.goto('/dashboard');
    const bell = page.getByRole('button', { name: 'Notificações' });
    const panel = page.locator('.popover');

    await bell.click();
    await expect(panel).toBeVisible();
    // A entrada termina: opaco e sem transform sobrando.
    await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    expect(await panel.evaluate((el) => getComputedStyle(el).transform)).toBe('none');

    // Ao fechar, fica na tela tocando a saída e só depois desmonta.
    // A saída dura 0,15 s: numa máquina lenta, conferir de fora chega tarde. Um
    // observador na própria página anota se ela aconteceu.
    await panel.evaluate((el) => {
      new MutationObserver(() => {
        if (el.getAttribute('data-closing') === 'true') document.documentElement.dataset.sawClosing = 'true';
      }).observe(el, { attributes: true, attributeFilter: ['data-closing'] });
    });
    await bell.click();
    await expect(panel).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-saw-closing', 'true');
  });

  test('com "reduzir movimento", nada repete nem espera para aparecer', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('poupay:motion', JSON.stringify({ state: { mode: 'reduced' }, version: 0 }));
    });
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveClass(/reduce-motion/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const offenders = await page.evaluate(() =>
      document.getAnimations().flatMap((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const el = effect?.target as Element | null;
        if (!effect || !el || el.classList.contains('animate-spin')) return [];
        const t = effect.getComputedTiming();
        const bad = t.iterations === Infinity || Number(t.delay) > 0;
        return bad ? [`${el.tagName}.${el.className}`.slice(0, 120)] : [];
      }),
    );
    expect(offenders).toEqual([]);
  });
});
