import { InvestmentsService } from './investments.service';

function setup(position: any, deletedCount = 1) {
  const tx = {
    investment: { deleteMany: jest.fn().mockResolvedValue({ count: deletedCount }) },
    account: { update: jest.fn() },
  };
  const prisma: any = {
    investment: { findUnique: jest.fn().mockResolvedValue({ id: 'i1', userId: 'u', accountId: 'corretora', quantity: 10, averagePrice: 100, ...position }) },
    $transaction: jest.fn(async (cb: any) => cb(tx)),
  };
  const accounts: any = { removeTransfer: jest.fn() };
  return { tx, accounts, service: new InvestmentsService(prisma, accounts, {} as any, {} as any) };
}

describe('InvestmentsService.deletePosition', () => {
  it('ativo com aporte: a exclusão da transferência cuida do saldo e do ativo', async () => {
    const { tx, accounts, service } = setup({ transferId: 't1' });
    await expect(service.deletePosition('i1', 'u')).resolves.toEqual({ deleted: true });
    expect(accounts.removeTransfer).toHaveBeenCalledWith('t1', 'u');
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('ativo "já possuía": desconta o valor investido uma vez', async () => {
    const { tx, service } = setup({ transferId: null });
    await service.deletePosition('i1', 'u');
    expect(tx.account.update).toHaveBeenCalledTimes(1);
    expect(tx.account.update).toHaveBeenCalledWith({ where: { id: 'corretora' }, data: { currentBalance: { decrement: 1000 } } });
  });

  it('toque duplo não desconta de novo', async () => {
    const { tx, service } = setup({ transferId: null }, 0);
    await expect(service.deletePosition('i1', 'u')).rejects.toThrow('Posição não encontrada');
    expect(tx.account.update).not.toHaveBeenCalled();
  });
});
