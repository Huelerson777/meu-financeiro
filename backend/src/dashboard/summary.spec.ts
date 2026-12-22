import { DashboardService } from './dashboard.service';

/** Banco falso que respeita o intervalo de datas pedido, como o de verdade. */
const inRange = (d: Date, r?: { gte?: Date; lt?: Date }) => (!r?.gte || d >= r.gte) && (!r?.lt || d < r.lt);

function fakePrisma(accounts: any[]): any {
  const transfers = [
    { fromId: 'cc', toId: 'inv', amount: 100, date: new Date(2025, 11, 10) },
    { fromId: 'cc', toId: 'inv', amount: 150, date: new Date(2026, 0, 10) },
    { fromId: 'cc', toId: 'inv', amount: 40, date: new Date(2026, 1, 10) },
  ];
  return {
    account: { findMany: jest.fn().mockResolvedValue(accounts) },
    transaction: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }), findMany: jest.fn().mockResolvedValue([]) },
    installment: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null, creditApplied: null } }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    transfer: { findMany: jest.fn(async ({ where }: any) => transfers.filter((t) => inRange(t.date, where.date))) },
    investment: {
      findMany: jest.fn(async ({ where }: any) =>
        [{ quantity: 2, averagePrice: 25, startDate: new Date(2026, 0, 20) }].filter((p) => inRange(p.startDate, where.startDate)),
      ),
    },
  };
}

const cc = { id: 'cc', type: 'CHECKING', includeInDashboard: true, currentBalance: 1000 };
const inv = { id: 'inv', type: 'INVESTMENT', includeInDashboard: true, currentBalance: 290 };
const off = { id: 'off', type: 'CHECKING', includeInDashboard: false, currentBalance: 77 };

describe('resumo do Início', () => {
  it('em janeiro, compara o investido com dezembro do ano anterior sem jogar dezembro no gráfico', async () => {
    const s = await new DashboardService(fakePrisma([cc, inv, off])).getSummary('u', 1, 2026);
    expect(s.totalInvested).toBe(200); // 150 transferidos + 2 x 25 que já possuía
    expect(s.comparison.investedChangePct).toBe(100); // dezembro teve 100
    expect(s.monthlyFlow.map((m) => m.investido)).toEqual([200, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('saldo e sobras: só contas do Início, e cada mês desfaz o que veio depois dele', async () => {
    const s = await new DashboardService(fakePrisma([cc, inv, off])).getSummary('u', 1, 2026);
    expect(s.currentBalance).toBe(1290);
    expect(s.leftovers).toBe(1040); // desfaz os 40 de fevereiro
    expect(s.comparison.leftoversChangePct).toBe(-12.6); // de 1190 para 1040
  });

  it('sem conta de investimento, o investido do mês é zero', async () => {
    const s = await new DashboardService(fakePrisma([cc])).getSummary('u', 1, 2026);
    expect(s.totalInvested).toBe(0);
  });
});
