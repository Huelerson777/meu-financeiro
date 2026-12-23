import { expect, it } from 'vitest';
import { nextBills } from './next-bills';

const bill = (id: string, dueDay: number, defaultAmount: number | null = 100) => ({ id, description: id, dueDay, defaultAmount });

it('começa pela próxima a vencer; o que já passou vai para o mês seguinte', () => {
  const list = nextBills([bill('luz', 5), bill('internet', 26), bill('aluguel', 23, null)], new Date(2026, 11, 23));
  expect(list.map((b) => [b.id, b.inDays])).toEqual([['aluguel', 0], ['internet', 3], ['luz', 13]]);
  expect(list[0].amount).toBeNull();
});

it('dia 31 vence no último dia do mês curto', () => {
  expect(nextBills([bill('a', 31)], new Date(2027, 1, 10))[0].date).toEqual(new Date(2027, 1, 28));
});

it('a já paga pula para o mês que vem e a vencida em aberto vem na frente', () => {
  const entries = [
    { recurringBillId: 'internet', status: 'PAID', date: '2026-12-20T00:00:00.000Z' },
    { recurringBillId: 'luz', status: 'PENDING', date: '2026-12-20T00:00:00.000Z' },
  ];
  const list = nextBills([bill('internet', 26), bill('luz', 20), bill('gás', 28)], new Date(2026, 11, 23), entries);
  expect(list.map((b) => [b.id, b.inDays])).toEqual([['luz', -3], ['gás', 5], ['internet', 34]]);
});
