import { describe, expect, it } from 'vitest';
import { buildInstallmentsAhead, type PendingTx } from './installments-ahead';

const now = new Date(2026, 11, 23);
/** Parcelas `from`..`total`, a primeira no mês `startMonth` (0 = janeiro de 2026). */
const purchase = (id: string, amount: number, from: number, total: number, startMonth: number): PendingTx[] =>
  Array.from({ length: total - from + 1 }, (_, i) => ({
    description: `${id} (${from + i}/${total})`, amount: String(amount), installmentGroupId: id,
    date: new Date(Date.UTC(2026, startMonth + i, 10)).toISOString(), installments: [{ number: from + i, totalCount: total, paid: false }],
  }));

describe('buildInstallmentsAhead', () => {
  it('não existe sem parcelas em aberto', () => {
    expect(buildInstallmentsAhead([], now)).toBeNull();
    expect(buildInstallmentsAhead([{ description: 'Luz', amount: 90, date: '2026-12-10' }, ...purchase('à vista', 50, 1, 1, 11)], now)).toBeNull();
  });

  it('soma por mês e diz quando a primeira acaba', () => {
    const a = buildInstallmentsAhead([...purchase('Sofá', 200, 5, 10, 11), ...purchase('Notebook', 300, 9, 10, 11)], now)!;
    expect(a.months.map((m) => m.total)).toEqual([500, 500, 200, 200, 200, 200]);
    expect(a.months.map((m) => m.label).slice(0, 2)).toEqual(['dez/26', 'jan/27']);
    expect(a.relief).toEqual({ label: 'fev/27', amount: 300, names: ['Notebook'] });
    expect(a.purchases[0]).toMatchObject({ name: 'Notebook', remaining: 2, totalCount: 10, left: 600, endsAt: 1 });
    expect(a.left).toBe(1800);
  });

  it('parcela atrasada pesa no mês atual', () => {
    const a = buildInstallmentsAhead(purchase('Celular', 100, 1, 3, 10), now)!;
    expect(a.months.map((m) => m.total)).toEqual([200, 100]);
  });

  it('junta as que acabam no mesmo mês', () => {
    expect(buildInstallmentsAhead([...purchase('A', 10, 1, 2, 11), ...purchase('B', 20, 1, 2, 11)], now)!.relief).toEqual({ label: 'fev/27', amount: 30, names: ['B', 'A'] });
  });
});
