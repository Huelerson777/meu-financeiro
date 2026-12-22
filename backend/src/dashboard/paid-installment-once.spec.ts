import { DashboardService } from './dashboard.service';
import { ReportsService } from '../reports/reports.service';

/**
 * Parcela paga fora do cartão existe em duas tabelas (transaction + installment).
 * O banco falso respeita o filtro `isInstallment`, então quem esquecer dele conta em dobro.
 */
const now = new Date();
const paidAt = new Date(now.getFullYear(), now.getMonth(), 1, 12);
const parcela = { userId: 'u', accountId: 'acc', cardId: null, isInstallment: true, type: 'EXPENSE', status: 'PAID', amount: 900, date: paidAt, description: 'Carro (1/2)' };

function fakePrisma(): any {
  return {
    account: {
      findFirst: jest.fn().mockResolvedValue({ id: 'acc', name: 'Conta', currentBalance: 5000 }),
      findMany: jest.fn().mockResolvedValue([{ id: 'acc', currentBalance: 5000 }]),
    },
    transaction: {
      findMany: jest.fn(async ({ where }: any) => (where.isInstallment === false ? [] : [parcela])),
    },
    installment: {
      findMany: jest.fn().mockResolvedValue([{ amount: 900, paidAt, transaction: { description: 'Carro (1/2)', cardId: null } }]),
    },
    transfer: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

describe('parcela paga fora do cartão conta uma vez só', () => {
  it('evolução do patrimônio', async () => {
    const points: any[] = await new DashboardService(fakePrisma()).getNetWorthTrend('u', 2);
    expect(Object.values(points[0])).toContain(5900); // mês passado, antes de pagar os 900
    expect(Object.values(points[1])).toContain(5000);
  });

  it('saldo de caixa no passado (sobra de meses anteriores)', async () => {
    const service: any = new DashboardService(fakePrisma());
    await expect(service.getCashBalancesAsOf('u', ['acc'], 5000, [new Date(now.getFullYear(), now.getMonth() + 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)])).resolves.toEqual([5000, 5900]);
  });

  it('extrato da conta', async () => {
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const statement = await new ReportsService(fakePrisma()).getAccountStatement('u', 'acc', `${month}-01`, `${month}-28`);
    expect(statement.openingBalance).toBe(5900);
    expect(statement.lines).toHaveLength(1);
    expect(statement.lines[0]).toMatchObject({ description: 'Carro (1/2)', kind: 'Parcela', balanceAfter: 5000 });
  });
});
