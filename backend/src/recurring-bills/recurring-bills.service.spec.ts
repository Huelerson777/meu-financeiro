import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RecurringBillsService } from './recurring-bills.service';

describe('RecurringBillsService', () => {
  const userId = 'u1';
  let prisma: any;
  let service: RecurringBillsService;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 1, 10)); // fevereiro/2026 (28 dias)
    prisma = {
      recurringBill: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      transaction: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      recurringBillSkip: { findMany: jest.fn().mockResolvedValue([]) },
      category: { findFirst: jest.fn() },
      account: { findFirst: jest.fn() },
    };
    service = new RecurringBillsService(prisma);
  });

  afterEach(() => jest.useRealTimers());

  it('create recusa categoria/conta de outro usuário', async () => {
    prisma.category.findFirst.mockResolvedValue(null);
    await expect(
      service.create(userId, { description: 'Luz', dueDay: 5, categoryId: 'c' } as any),
    ).rejects.toThrow(ForbiddenException);
    prisma.category.findFirst.mockResolvedValue({ id: 'c' });
    prisma.account.findFirst.mockResolvedValue(null);
    await expect(
      service.create(userId, { description: 'Luz', dueDay: 5, categoryId: 'c', accountId: 'a' } as any),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.recurringBill.create).not.toHaveBeenCalled();
  });

  it('create usa EXPENSE e ativo como padrão', async () => {
    prisma.recurringBill.create.mockResolvedValue({});
    await service.create(userId, { description: 'Luz', dueDay: 5 } as any);
    const data = prisma.recurringBill.create.mock.calls[0][0].data;
    expect(data.type).toBe('EXPENSE');
    expect(data.isActive).toBe(true);
  });

  it('update propaga valor só para lançamentos PENDING', async () => {
    prisma.recurringBill.findFirst.mockResolvedValue({ id: 'r1' });
    prisma.recurringBill.update.mockResolvedValue({ id: 'r1' });
    await service.update('r1', userId, { defaultAmount: 99 } as any);
    expect(prisma.transaction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { recurringBillId: 'r1', status: 'PENDING' },
        data: expect.objectContaining({ amount: 99 }),
      }),
    );
  });

  it('remove lança NotFound se não for do usuário', async () => {
    prisma.recurringBill.findFirst.mockResolvedValue(null);
    await expect(service.remove('r1', userId)).rejects.toThrow(NotFoundException);
  });

  describe('sync', () => {
    it('gera lançamento do mês e limita o dia de vencimento ao último dia', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([
        { id: 'r1', description: 'Aluguel', dueDay: 31, defaultAmount: 1200, type: 'EXPENSE', accountId: 'a', categoryId: 'c' },
      ]);
      prisma.transaction.findFirst.mockResolvedValue(null);
      const result = await service.sync(userId);
      expect(result).toEqual({ generated: 1 });
      const data = prisma.transaction.create.mock.calls[0][0].data;
      expect(data.date).toEqual(new Date(2026, 1, 28));
      expect(data.status).toBe('PENDING');
      expect(data.amount).toBe(1200);
    });

    it('é idempotente: não duplica se o mês já tem lançamento', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([{ id: 'r1', dueDay: 5, defaultAmount: 10 }]);
      prisma.transaction.findMany.mockResolvedValueOnce([{ recurringBillId: 'r1' }]);
      expect(await service.sync(userId)).toEqual({ generated: 0 });
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('a conta do mês passado paga neste mês não impede a deste mês', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([{ id: 'r1', description: 'Luz', dueDay: 5, defaultAmount: 10, type: 'EXPENSE' }]);
      // Como o banco: janeiro pago em 03/02 só aparece para quem procura por janeiro.
      const january = { id: 't', recurringBillId: 'r1', recurringMonth: '2026-01', date: new Date(2026, 1, 3) };
      prisma.transaction.findMany.mockImplementation(async ({ where }: any) => {
        if (where.externalId) return []; // pagamentos trazidos pelo banco
        const hit = where.OR
          ? where.OR.some((o: any) => o.recurringMonth === january.recurringMonth)
          : where.date && january.date >= where.date.gte && january.date < where.date.lt;
        return hit ? [january] : [];
      });
      expect(await service.sync(userId)).toEqual({ generated: 1 });
      expect(prisma.transaction.create.mock.calls[0][0].data).toMatchObject({ recurringMonth: '2026-02', status: 'PENDING' });
    });

    it('não recria a conta num mês que o usuário pulou', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([{ id: 'r1', description: 'Futebol', dueDay: 10, defaultAmount: 80, type: 'EXPENSE' }]);
      prisma.transaction.findFirst.mockResolvedValue(null);
      prisma.recurringBillSkip.findMany.mockResolvedValue([{ recurringBillId: 'r1' }]);
      expect(await service.sync(userId)).toEqual({ generated: 0 });
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('vincula o pagamento que o banco já trouxe em vez de gerar um em aberto duplicado', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([{ id: 'r1', description: 'Energia', dueDay: 10, defaultAmount: 300, type: 'EXPENSE', accountId: 'a' }]);
      prisma.transaction.findFirst.mockResolvedValue(null);
      prisma.transaction.findMany
        .mockResolvedValueOnce([]) // já gerado?
        .mockResolvedValueOnce([{ id: 'bank1', description: 'Pagamento para CELESC DISTRIBUICAO S.A' }]);
      expect(await service.sync(userId)).toEqual({ generated: 0 });
      expect(prisma.transaction.update).toHaveBeenCalledWith({ where: { id: 'bank1' }, data: { recurringBillId: 'r1', recurringMonth: '2026-02' } });
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('confere todas as contas de uma vez e gera só a que falta', async () => {
      const bill = { dueDay: 5, defaultAmount: 10, type: 'EXPENSE' };
      prisma.recurringBill.findMany.mockResolvedValue([
        { ...bill, id: 'r1', description: 'Luz' },
        { ...bill, id: 'r2', description: 'Água' },
        { ...bill, id: 'r3', description: 'Futebol' },
      ]);
      prisma.transaction.findMany.mockResolvedValueOnce([{ recurringBillId: 'r1' }]);
      prisma.recurringBillSkip.findMany.mockResolvedValue([{ recurringBillId: 'r3' }]);
      expect(await service.sync(userId)).toEqual({ generated: 1 });
      expect(prisma.transaction.create.mock.calls.map(([c]: any) => c.data.recurringBillId)).toEqual(['r2']);
      expect(prisma.transaction.findMany.mock.calls[0][0].where.recurringBillId).toEqual({ in: ['r1', 'r2', 'r3'] });
    });

    it('sem valor padrão usa o último valor pago (ou 0)', async () => {
      prisma.recurringBill.findMany.mockResolvedValue([{ id: 'r1', dueDay: 5, defaultAmount: null, type: 'EXPENSE' }]);
      prisma.transaction.findFirst.mockResolvedValueOnce({ amount: '87.9' }); // último pago
      await service.sync(userId);
      expect(prisma.transaction.create.mock.calls[0][0].data.amount).toBe(87.9);
    });
  });
});
