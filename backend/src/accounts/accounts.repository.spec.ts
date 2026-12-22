import { AccountsRepository } from './accounts.repository';

function setup(deletedCount: number) {
  const tx = {
    investment: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    transfer: { deleteMany: jest.fn().mockResolvedValue({ count: deletedCount }) },
    account: { update: jest.fn() },
  };
  const prisma: any = { $transaction: jest.fn(async (cb: any) => cb(tx)) };
  return { tx, repository: new AccountsRepository(prisma) };
}

const transfer = { id: 't1', fromId: 'corrente', toId: 'corretora', amount: 1000 };

describe('AccountsRepository.deleteTransfer', () => {
  it('excluir o aporte leva junto o ativo criado por ele e desfaz o saldo uma vez', async () => {
    const { tx, repository } = setup(1);
    await repository.deleteTransfer(transfer);
    expect(tx.investment.deleteMany).toHaveBeenCalledWith({ where: { transferId: 't1' } });
    expect(tx.account.update.mock.calls.map(([arg]) => arg)).toEqual([
      { where: { id: 'corrente' }, data: { currentBalance: { increment: 1000 } } },
      { where: { id: 'corretora' }, data: { currentBalance: { decrement: 1000 } } },
    ]);
  });

  it('segunda exclusão simultânea (toque duplo) não mexe no saldo', async () => {
    const { tx, repository } = setup(0);
    await expect(repository.deleteTransfer(transfer)).rejects.toThrow('Transferência não encontrada');
    expect(tx.account.update).not.toHaveBeenCalled();
  });
});
