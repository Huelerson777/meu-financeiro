import { DashboardService } from './dashboard.service';

describe('DashboardService — contas em aberto de meses anteriores', () => {
  const bill = (id: string, date: Date, amount = 100) => ({
    id, type: 'EXPENSE', description: id, amount, date, recurringBillId: null, accountId: null, account: null, category: null,
  });
  const installment = (id: string, dueDate: Date, amount: number, cardId: string | null) => ({
    id, amount, dueDate, number: 1, totalCount: 1,
    transaction: { description: id, cardId, card: cardId ? { name: 'Cartão', color: null, paymentAccountId: null } : null, category: null },
  });

  function build({ bills = [] as any[], installments = [] as any[], credits = [] as any[], consumed = [] as any[] }) {
    const inRange = (d: Date, r: any) => (!r.gte || d >= r.gte) && d < r.lt;
    const prisma: any = {
      transaction: {
        groupBy: jest.fn().mockResolvedValue([]),
        findMany: jest.fn(async ({ where }: any) =>
          where.status === 'PENDING' ? bills.filter((b) => inRange(b.date, where.date)) : credits),
      },
      installment: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
        findMany: jest.fn(async ({ where }: any) => (where.paid ? consumed : installments).filter((i) => inRange(i.dueDate, where.dueDate))),
      },
    };
    return new DashboardService(prisma);
  }

  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-02T15:00:00Z')));
  afterEach(() => jest.useRealTimers());

  const data = {
    bills: [bill('luz-nov', new Date(2026, 10, 28), 90), bill('luz-dez', new Date(2026, 11, 28), 110)],
    installments: [installment('sofa-out', new Date(2026, 9, 10), 50, null)],
  };

  it('na virada do mês as atrasadas continuam visíveis, fora do total do mês', async () => {
    const r = await build(data).getPaymentsStatus('u1', 12, 2026);
    expect(r.previousOpenItems.map((i) => [i.id, i.isOverdue])).toEqual([['sofa-out', true], ['luz-nov', true]]);
    expect(r.openItems.map((i) => i.id)).toEqual(['luz-dez']);
    expect(r.openExpenseTotal).toBe(110);
  });

  it('em outros meses mostra só o próprio mês', async () => {
    const nov = await build(data).getPaymentsStatus('u1', 11, 2026);
    expect(nov.openItems.map((i) => i.id)).toEqual(['luz-nov']);
    expect(nov.previousOpenItems).toEqual([]);
    expect((await build(data).getPaymentsStatus('u1', 1, 2027)).previousOpenItems).toEqual([]);
  });

  it('fatura antiga coberta por estorno não volta como atrasada', async () => {
    const r = await build({
      installments: [installment('coberta', new Date(2026, 10, 10), 80, 'c1'), installment('devendo', new Date(2026, 9, 10), 80, 'c1')],
      credits: [{ cardId: 'c1', date: new Date(2026, 10, 10), amount: -80 }],
    }).getPaymentsStatus('u1', 12, 2026);
    expect(r.previousOpenItems.map((i) => i.id)).toEqual(['devendo']);
  });

  it('estorno que já abateu parcelas pagas não esconde o que voltou a ficar em aberto', async () => {
    const r = await build({
      installments: [installment('desfeita', new Date(2026, 10, 10), 80, 'c1')],
      credits: [{ cardId: 'c1', date: new Date(2026, 10, 10), amount: -80 }],
      consumed: [{ creditApplied: 50, dueDate: new Date(2026, 10, 10), transaction: { cardId: 'c1' } }],
    }).getPaymentsStatus('u1', 12, 2026);
    expect(r.previousOpenItems.map((i) => i.id)).toEqual(['desfeita']);
  });

  it('às 22h do último dia em Brasília ainda é o mesmo mês e nada de hoje está atrasado', async () => {
    jest.setSystemTime(new Date('2026-12-01T01:00:00Z')); // 30/11, 22h
    const r = await build({ bills: [bill('hoje', new Date(2026, 10, 30)), bill('out', new Date(2026, 9, 5))] }).getPaymentsStatus('u1', 11, 2026);
    expect(r.openItems.map((i) => [i.id, i.isOverdue])).toEqual([['hoje', false]]);
    expect(r.previousOpenItems.map((i) => i.id)).toEqual(['out']);
  });
});
