import { expect, test } from '@playwright/test';

const PAGES = [
  '/dashboard', '/transactions', '/accounts', '/cards', '/recurring-bills', '/budgets', '/goals',
  '/investments', '/projection', '/reports', '/summary', '/open-finance', '/settings', '/import', '/calendar',
];

for (const [name, width] of [['celular', 375], ['computador', 1440]] as const) {
  test(`o objeto 3D não cobre o título nem o subtítulo (${name})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 850 });
    for (const path of PAGES) {
      await page.goto(path);
      const title = page.getByRole('heading', { level: 1 }).first();
      const scene = title.locator('xpath=following-sibling::div[1]');
      await expect(scene).toBeAttached();
      const overlaps = await title.evaluate((h1) => {
        const object = h1.nextElementSibling!.getBoundingClientRect();
        const subtitle = h1.parentElement!.querySelector('p');
        // Largura do texto em si: uma palavra maior que a coluna vaza dela.
        const covers = (el: Element | null, bleed = 0) => {
          if (!el) return false;
          const range = document.createRange();
          range.selectNodeContents(el);
          const r = range.getBoundingClientRect();
          return r.right > object.left + 1 && r.left < object.right && r.bottom > object.top && r.top < object.bottom - bleed;
        };
        // a cena tem 12px de borda vazia embaixo
        return { title: covers(h1), subtitle: covers(subtitle, 12) };
      });
      expect(overlaps, path).toEqual({ title: false, subtitle: false });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
