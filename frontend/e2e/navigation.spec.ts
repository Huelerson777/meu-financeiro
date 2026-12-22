import { expect, test } from '@playwright/test';

/** Cada tela principal abre sem erro de JavaScript e mostra o título. */
const PAGES: [string, RegExp][] = [
  ['/dashboard', /Bom dia|Boa (tarde|noite|madrugada)/],
  ['/transactions', /Transações/],
  ['/accounts', /Contas/],
  ['/cards', /Cartões/],
  ['/recurring-bills', /Recorrentes|Contas fixas/i],
  ['/goals', /Metas/],
  ['/investments', /Investimentos/],
  ['/reports', /Fluxo de Caixa/],
  ['/settings', /Configurações|Conta/i],
];

for (const [path, title] of PAGES) {
  test(`abre ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(title);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
    expect(errors, errors.join('\n')).toEqual([]);
  });
}
