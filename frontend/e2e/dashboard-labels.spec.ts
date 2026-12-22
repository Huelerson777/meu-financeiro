import { expect, test } from '@playwright/test';
import { call, login } from './support/api';

// O texto do anel só aparece com receita recebida no mês.
let token: string;
const created: string[] = [];

test.beforeAll(async () => {
  token = (await login())!;
  const res = await call('GET', '/accounts', undefined, token);
  const account = (Array.isArray(res) ? res : res.accounts ?? res.items)[0];
  const date = new Date().toISOString(); // com a hora: só o dia viraria o mês anterior no dia 1º, no fuso do Brasil
  for (const [type, amount] of [['INCOME', 200], ['EXPENSE', 90]] as const) {
    const tx = await call('POST', '/transactions', { accountId: account.id, type, description: 'Teste do anel', amount, date, status: 'PAID' }, token);
    created.push(tx.id);
  }
});

test.afterAll(async () => {
  for (const id of created) await call('DELETE', `/transactions/${id}`, undefined, token);
});

for (const [name, width] of [['celular', 375], ['computador', 1440]] as const) {
  test(`textos do anel e da linha do mês não se cobrem (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/dashboard');

    const note = page.getByText(/^gastou \d+%$/);
    await expect(note).toBeVisible();
    // Os cantos do texto ficam dentro do anel de dentro (raio 66 de um desenho de 200).
    const fits = await note.evaluate((el) => {
      const dial = el.closest('.aspect-square')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el.parentElement!);
      const text = range.getBoundingClientRect();
      const cx = dial.left + dial.width / 2;
      const cy = dial.top + dial.height / 2;
      const inner = (dial.width / 200) * 64;
      return [text.left, text.right].every((x) => Math.hypot(x - cx, text.bottom - cy) < inner);
    });
    expect(fits).toBe(true);

    const river = page.getByRole('img', { name: /Resultado acumulado do mês/ });
    const overlaps = await river.evaluate((el) => {
      const labels = [...el.querySelectorAll('span.whitespace-nowrap')].map((s) => s.getBoundingClientRect()).filter((r) => r.width > 0);
      return labels.some((a, i) => labels.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
    });
    expect(overlaps).toBe(false);
  });
}
