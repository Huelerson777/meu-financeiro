import { TransactionsService } from './transactions.service';

const d = (s: string) => new Date(`${s}T12:00:00Z`);

function setup() {
  const tx = {
    transaction: { create: jest.fn(), update: jest.fn(), delete: jest.fn(), findFirst: jest.fn() },
    account: { update: jest.fn() },
    recurringBillSkip: { upsert: jest.fn() },
  };
  const prisma: any = {
    account: { findFirst: jest.fn().mockResolvedValue({ id: 'acc' }) },
    category: { findMany: jest.fn().mockResolvedValue([]) },
    transaction: { findMany: jest.fn() },
    installment: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (cb: any) => cb(tx)),
  };
  return { prisma, tx, service: new TransactionsService(prisma) };
}

describe('contas fixas x banco', () => {
  it('importFromBank baixa a conta fixa em aberto com o valor real, sem criar lançamento novo', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany
      .mockResolvedValueOnce([]) // externalIds já conhecidos
      .mockResolvedValueOnce([{ id: 'p1', description: 'Energia', amount: 303.55, date: d('2026-11-10'), type: 'EXPENSE' }]);
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:1', date: d('2026-11-06'), description: 'Pagamento para CELESC DISTRIBUICAO S.A', amount: -245.65 },
    ]);
    expect(r).toEqual({ created: 0, settledRecurring: 1 });
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.transaction.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { status: 'PAID', amount: 245.65, date: d('2026-11-06'), accountId: 'acc', externalId: 'pluggy:1' },
    });
    expect(tx.account.update).toHaveBeenCalledTimes(1); // saldo mexe uma única vez
  });

  it('importFromBank grava o lançamento novo sem categoria (o usuário categoriza depois)', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany
      .mockResolvedValueOnce([]) // externalIds já conhecidos
      .mockResolvedValueOnce([]); // nenhuma conta fixa em aberto
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:9', date: d('2026-11-07'), description: 'PIX ENVIADO MERCADO SAO JOAO', amount: -80 },
    ]);
    expect(r).toEqual({ created: 1, settledRecurring: 0 });
    expect(tx.transaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ categoryId: null, type: 'EXPENSE', amount: 80, externalId: 'pluggy:9' }),
    });
    // não consulta histórico nem categorias pra adivinhar
    expect(prisma.category.findMany).not.toHaveBeenCalled();
  });

  it('não importa a saída do banco que é a fatura de cartão já baixada no app (evita descontar 2x)', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany.mockResolvedValue([]);
    const at = new Date('2026-11-06T00:00:00Z');
    prisma.installment.findMany.mockResolvedValue(
      [3.86, 235.47, 34.99, 5.9, 110].map((amount) => ({ amount, paidAt: at, transaction: { cardId: 'card' } })),
    );
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:fat', date: d('2026-11-06'), description: 'Pagamento para BANCO XP S.A', amount: -390.22 },
    ]);
    expect(r.created).toBe(0);
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('reconhece no banco a fatura paga com estorno pelo valor que saiu da conta', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany.mockResolvedValue([]);
    const paidAt = new Date('2026-11-06T00:00:00Z');
    prisma.installment.findMany.mockResolvedValue([
      { amount: 200, creditApplied: 66.67, paidAt, transaction: { cardId: 'card' } },
      { amount: 100, creditApplied: 33.33, paidAt, transaction: { cardId: 'card' } },
    ]);
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:fat', date: d('2026-11-06'), description: 'Pagamento de fatura', amount: -200 },
    ]);
    expect(r.created).toBe(0);
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('gasto comum continua virando lançamento novo', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany.mockResolvedValue([]);
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:2', date: d('2026-11-06'), description: 'Pix enviado para Carolina', amount: -25 },
    ]);
    expect(r.created).toBe(1);
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
  });

  it('excluir o pendente de uma conta fixa registra o mês pulado', async () => {
    const { tx, service } = setup();
    tx.transaction.findFirst.mockResolvedValue({
      id: 't', type: 'EXPENSE', status: 'PENDING', accountId: 'acc', amount: 80, recurringBillId: 'r1', date: new Date('2026-11-10T00:00:00Z'),
    });
    await service.remove('t', 'u');
    expect(tx.recurringBillSkip.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { recurringBillId_month: { recurringBillId: 'r1', month: '2026-11' } } }),
    );
    expect(tx.transaction.delete).toHaveBeenCalled();
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('excluir o pendente adiado pula o mês da conta, não o da data nova', async () => {
    const { tx, service } = setup();
    tx.transaction.findFirst.mockResolvedValue({
      id: 't', type: 'EXPENSE', status: 'PENDING', accountId: 'acc', amount: 80, recurringBillId: 'r1', recurringMonth: '2026-11', date: new Date('2026-12-02T00:00:00Z'),
    });
    await service.remove('t', 'u');
    expect(tx.recurringBillSkip.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { recurringBillId: 'r1', month: '2026-11' } }),
    );
  });

  it('funde conta fixa marcada à mão com o mesmo pagamento do banco e devolve o saldo duplicado', async () => {
    const { prisma, tx, service } = setup();
    const bank = { id: 'b1', accountId: 'acc', type: 'EXPENSE', amount: 245.65, date: d('2026-11-06'), description: 'Pagamento para CELESC DISTRIBUICAO S.A', categoryId: 'x', recurringBillId: null };
    const manual = { id: 'm1', accountId: 'acc', type: 'EXPENSE', amount: 245.65, date: d('2026-11-10'), description: 'Energia', categoryId: 'casa', recurringBillId: 'r1' };
    prisma.transaction.findMany.mockResolvedValueOnce([bank]).mockResolvedValueOnce([manual]);
    const r = await service.mergeManualRecurringWithBank('u');
    expect(r.merged).toBe(1);
    expect(tx.transaction.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
    expect(tx.transaction.update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { recurringBillId: 'r1', recurringMonth: '2026-11', categoryId: 'casa' } });
    expect(tx.account.update).toHaveBeenCalledWith({ where: { id: 'acc' }, data: { currentBalance: { decrement: -245.65 } } });
  });

  it('não funde quando o valor difere mais de R$ 1 (outro mês)', async () => {
    const { prisma, tx, service } = setup();
    const bank = { id: 'b1', accountId: 'acc', type: 'EXPENSE', amount: 245.65, date: d('2026-11-06'), description: 'CELESC', categoryId: null, recurringBillId: null };
    const manual = { id: 'm1', accountId: 'acc', type: 'EXPENSE', amount: 303.55, date: d('2026-10-10'), description: 'Energia', categoryId: 'casa', recurringBillId: 'r1' };
    prisma.transaction.findMany.mockResolvedValueOnce([bank]).mockResolvedValueOnce([manual]);
    expect((await service.mergeManualRecurringWithBank('u')).merged).toBe(0);
    expect(tx.transaction.delete).not.toHaveBeenCalled();
  });

  it('não funde pagamentos de meses diferentes, mesmo com o mesmo valor', async () => {
    const { prisma, tx, service } = setup();
    const bank = { id: 'b1', accountId: 'acc', type: 'EXPENSE', amount: 99.9, date: d('2026-08-10'), description: 'MHNET TELECOM', categoryId: null, recurringBillId: null };
    const manual = { id: 'm1', accountId: 'acc', type: 'EXPENSE', amount: 99.9, date: d('2026-12-10'), description: 'Internet', categoryId: 'casa', recurringBillId: 'r1' };
    for (const date of [d('2026-12-10'), d('2026-07-10')]) {
      prisma.transaction.findMany.mockResolvedValueOnce([bank]).mockResolvedValueOnce([{ ...manual, date }]);
      expect((await service.mergeManualRecurringWithBank('u')).merged).toBe(0);
    }
    expect(tx.transaction.delete).not.toHaveBeenCalled();
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('parcelas fora do cartão pagas no mesmo dia: cada débito do banco casa com a sua', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany.mockResolvedValue([]);
    prisma.installment.findMany.mockResolvedValue([
      { id: 'carro', amount: 900, paidAt: d('2026-12-10'), transaction: { cardId: null } },
      { id: 'consorcio', amount: 400, paidAt: d('2026-12-10'), transaction: { cardId: null } },
    ]);
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:a', date: d('2026-12-10'), description: 'BOLETO BANCO X', amount: -900 },
      { externalId: 'pluggy:b', date: d('2026-12-10'), description: 'BOLETO CONSORCIO', amount: -400 },
    ]);
    expect(r.created).toBe(0);
    expect(tx.account.update).not.toHaveBeenCalled();
  });

  it('uma baixa descarta um débito só: outro gasto de mesmo valor é importado', async () => {
    const { prisma, tx, service } = setup();
    prisma.transaction.findMany.mockResolvedValue([]);
    prisma.installment.findMany.mockResolvedValue([
      { id: 'p', amount: 100, paidAt: d('2026-12-10'), transaction: { cardId: null } },
    ]);
    const r = await service.importFromBank('u', 'acc', [
      { externalId: 'pluggy:pago', date: d('2026-12-10'), description: 'BOLETO', amount: -100 },
      { externalId: 'pluggy:outro', date: d('2026-12-12'), description: 'MERCADO', amount: -100 },
    ]);
    expect(r.created).toBe(1);
    expect(tx.transaction.create).toHaveBeenCalledWith({ data: expect.objectContaining({ externalId: 'pluggy:outro' }) });
  });
});
