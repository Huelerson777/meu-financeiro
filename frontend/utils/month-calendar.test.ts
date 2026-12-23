import { describe, expect, it } from 'vitest';
import { buildMonthCalendar, type CalendarTx } from './month-calendar';

const tx = (p: Partial<CalendarTx>): CalendarTx => ({ id: Math.random().toString(), type: 'EXPENSE', description: 'x', amount: 10, date: '2026-12-05T00:00:00.000Z', ...p });
const open = (dueDate: string, isOverdue = false) => ({ id: dueDate, kind: 'transaction' as const, type: 'EXPENSE' as const, description: 'Aluguel', amount: 900, dueDate, source: '—', category: null, isOverdue });

describe('buildMonthCalendar', () => {
  it('monta o mês e alinha pelo dia da semana', () => {
    const c = buildMonthCalendar(12, 2026, [], [], '2026-12-23');
    expect(c.days).toHaveLength(31);
    expect(c.offset).toBe(2); // 1/12/2026 é terça
    expect(c.days[22]).toMatchObject({ isToday: true, isFuture: false });
    expect(c).toMatchObject({ topDay: null, quietDays: 23, passedDays: 23 });
  });

  it('põe cada lançamento no dia certo, sem escorregar pelo fuso', () => {
    const c = buildMonthCalendar(12, 2026, [tx({ amount: '40.50' }), tx({ amount: 9.5 }), tx({ type: 'INCOME', amount: 100 })], [], '2026-12-23');
    expect(c.days[4]).toMatchObject({ spent: 50, received: 100 });
    expect(c.topDay?.day).toBe(5);
    expect(c.quietDays).toBe(22);
  });

  it('compra no cartão conta no dia do pagamento', () => {
    const c = buildMonthCalendar(12, 2026, [tx({ cardId: 'c', date: '2027-01-17T00:00:00.000Z', installments: [{ paid: true, paidAt: '2026-12-10T00:00:00.000Z' }] })], [], '2026-12-23');
    expect(c.days[9].spent).toBe(10);
  });

  it('ignora transferências e contas fora do Início', () => {
    const c = buildMonthCalendar(12, 2026, [tx({ type: 'TRANSFER' }), tx({ accountId: 'fora' })], [], '2026-12-23', new Set(['fora']));
    expect(c.days[4].entries).toEqual([]);
  });

  it('separa o que vence do que já saiu, com o que falta pagar primeiro', () => {
    const c = buildMonthCalendar(12, 2026, [tx({ date: '2026-12-10T00:00:00.000Z', amount: 5000 })], [open('2026-12-10T00:00:00.000Z', true), open('2026-12-28T00:00:00.000Z')], '2026-12-23');
    expect(c.days[9]).toMatchObject({ spent: 5000, due: 900, overdue: true });
    expect(c.days[9].entries.map((e) => e.state)).toEqual(['overdue', 'done']);
    expect(c.days[27]).toMatchObject({ due: 900, overdue: false, spent: 0, heat: 0 });
  });
});
