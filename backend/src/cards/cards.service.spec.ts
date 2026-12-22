import { CardsService } from './cards.service';
import { parseDateOnly } from '../common/utils/date-only';

describe('CardsService — regras puras', () => {
  const service = new CardsService({} as any) as any;

  describe('splitAmount', () => {
    it('divide igualmente quando exato', () => {
      expect(service.splitAmount(300, 3)).toEqual([100, 100, 100]);
    });

    it('joga o resto de centavos na última parcela e soma o total', () => {
      const parts = service.splitAmount(100, 3);
      expect(parts).toEqual([33.33, 33.33, 33.34]);
      expect(Math.round(parts.reduce((a: number, b: number) => a + b, 0) * 100) / 100).toBe(100);
    });
  });

  describe('calculateInstallmentDueDate', () => {
    it('compra antes do fechamento cai na fatura do mês (vence no mesmo mês se dueDay >= closingDay)', () => {
      const due = service.calculateInstallmentDueDate(new Date(2026, 0, 2), 3, 10, 0);
      expect(due).toEqual(new Date(2026, 0, 10));
    });

    it('compra no dia do fechamento ou depois vai para o ciclo seguinte', () => {
      const due = service.calculateInstallmentDueDate(new Date(2026, 0, 3), 3, 10, 0);
      expect(due).toEqual(new Date(2026, 1, 10));
    });

    it('vencimento antes do fechamento cai no mês seguinte ao ciclo', () => {
      const due = service.calculateInstallmentDueDate(new Date(2026, 0, 10), 27, 3, 0);
      expect(due).toEqual(new Date(2026, 1, 3));
    });

    it('vencimento dia 31 não transborda em mês curto', () => {
      // fecha dia 5, vence dia 31: compra em 02/jan -> ciclo jan; parcela 1 em fevereiro vence 28/fev
      expect(service.calculateInstallmentDueDate(new Date(2026, 0, 2), 5, 31, 1)).toEqual(new Date(2026, 1, 28));
      expect(service.calculateInstallmentDueDate(new Date(2026, 0, 2), 5, 31, 3)).toEqual(new Date(2026, 3, 30));
    });

    it('cada parcela cai um mês depois, virando o ano', () => {
      const due = service.calculateInstallmentDueDate(new Date(2026, 10, 20), 5, 12, 2);
      expect(due).toEqual(new Date(2027, 1, 12));
    });
  });

  describe('computeRecurringDueDate', () => {
    it('limita o dia de cobrança ao último dia do mês', () => {
      const due = service.computeRecurringDueDate({ closingDay: 25, dueDay: 28 }, 31, new Date(2026, 1, 10));
      // 28/fev (limite) ainda é >= fechamento 25 → próximo ciclo, vence 28/mar
      expect(due).toEqual(new Date(2026, 2, 28));
    });
  });

  describe('parseDateOnly', () => {
    it('interpreta YYYY-MM-DD como dia local (sem deslocar o mês no dia 1º)', () => {
      const d = parseDateOnly('2026-03-01');
      expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 1]);
    });
  });

  describe('getInvoices', () => {
    const tx = (over: any) => ({
      id: 't', description: 'x', amount: 100, date: new Date(2026, 0, 10), purchaseDate: new Date(2026, 0, 2),
      createdAt: new Date(2026, 0, 2), category: null, categoryId: null, installmentGroupId: null,
      isInstallment: true, cardRecurringPurchaseId: null, installments: [{ id: 'i', paid: false, paidAt: null, paidFromAccount: null }],
      ...over,
    });

    it('agrupa por mês, soma total e em aberto, e marca estornos', async () => {
      const prisma: any = {
        card: { findUnique: jest.fn().mockResolvedValue({ id: 'c', userId: 'u' }) },
        transaction: {
          findMany: jest.fn().mockResolvedValue([
            tx({ id: 'a', amount: 100 }),
            tx({ id: 'b', amount: 50, installments: [{ id: 'j', paid: true, paidAt: new Date(), paidFromAccount: { name: 'Conta' } }] }),
            tx({ id: 'c', amount: -20, isInstallment: false, installments: [] }),
            tx({ id: 'd', amount: 70, date: new Date(2026, 1, 10) }),
          ]),
        },
      };
      const svc = new CardsService(prisma);
      const invoices = await svc.getInvoices('c', 'u');
      expect(invoices.map((i) => i.month)).toEqual(['2026-01', '2026-02']);
      expect(invoices[0].total).toBe(130);
      expect(invoices[0].openTotal).toBe(80);
      expect(invoices[0].items.find((i) => i.id === 'c')!.isCredit).toBe(true);
      expect(invoices[1].openTotal).toBe(70);
    });
  });
});

describe('CardsService — updatePurchase em compra sem installmentGroupId', () => {
  // Compra à vista importada do banco (Open Finance): não tem grupo, o
  // identificador que o frontend manda é o id da própria transação.
  function build() {
    const tx = {
      account: { update: jest.fn() },
      transaction: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'new-1', ...data })),
      },
      installment: { create: jest.fn() },
      card: { update: jest.fn() },
    };
    const original = {
      id: 't1',
      cardId: 'c1',
      amount: 100,
      date: new Date(2026, 10, 17),
      purchaseDate: new Date(2026, 10, 5),
      installmentGroupId: null,
      externalId: 'pluggy:abc',
      cardRecurringPurchaseId: null,
      installments: [{ number: 1, paid: false, paidFromAccountId: null, amount: 100 }],
    };
    const prisma: any = {
      transaction: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([]) // busca pelo grupo: nada
          .mockResolvedValueOnce([original]), // busca pelo id
      },
      card: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', userId: 'u1', limitAmount: 1000, usedLimit: 100, closingDay: 10, dueDay: 17 }),
      },
      $transaction: jest.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    return { service: new CardsService(prisma), tx };
  }

  it('apaga a transação original pelo id (antes sobrava e a compra duplicava)', async () => {
    const { service, tx } = build();
    await service.updatePurchase('t1', 'u1', {
      description: 'Mercado',
      totalAmount: 120,
      installmentsCount: 1,
      purchaseDate: '2026-11-05',
    } as any);

    expect(tx.transaction.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['t1'] }, userId: 'u1', installments: { none: { paid: true } } },
    });
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    expect(tx.card.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { usedLimit: { increment: 20 } } });
  });

  it('mantém o externalId na compra recriada, pra próxima sincronização não reimportar', async () => {
    const { service, tx } = build();
    await service.updatePurchase('t1', 'u1', {
      description: 'Mercado',
      totalAmount: 120,
      installmentsCount: 2,
      purchaseDate: '2026-11-05',
    } as any);

    const created = tx.transaction.create.mock.calls.map(([arg]: any) => arg.data);
    expect(created).toHaveLength(2);
    expect(created[0].externalId).toBe('pluggy:abc');
    expect(created[1].externalId).toBeUndefined();
  });
});

describe('CardsService — syncRecurringPurchases', () => {
  it('duas sincronizações simultâneas geram a cobrança do mês uma vez só', async () => {
    let generated = false;
    const tx = {
      transaction: { create: jest.fn().mockImplementation(() => { generated = true; return Promise.resolve({ id: 'occ-1' }); }) },
      installment: { create: jest.fn() },
      card: { update: jest.fn() },
    };
    const recurring = {
      id: 'r1', userId: 'u1', cardId: 'c1', categoryId: null, description: 'Streaming', amount: 30, chargeDay: 5,
      card: { id: 'c1', isArchived: false, closingDay: 10, dueDay: 17 },
    };
    const prisma: any = {
      cardRecurringPurchase: { findMany: jest.fn().mockResolvedValue([recurring]) },
      transaction: {
        // "já gerou este mês?" — responde depois de um tempinho, como o banco real.
        findFirst: jest.fn().mockImplementation(async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return generated ? { id: 'occ-1' } : null;
        }),
      },
      $transaction: jest.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const service = new CardsService(prisma);

    const results = await Promise.all([service.syncRecurringPurchases('u1'), service.syncRecurringPurchases('u1')]);

    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    expect(tx.card.update).toHaveBeenCalledTimes(1);
    expect(results).toEqual([{ generated: 1 }, { generated: 1 }]);
  });
});

describe('CardsService — pagamento de parcela (duplo clique / duas abas)', () => {
  // Simula o banco: a parcela só pode ser marcada como paga uma vez, e a
  // transação inteira é desfeita se o callback lançar erro.
  function build({ cardId = 'c1' as string | null, credits = [] as { amount: number }[] } = {}) {
    const state = { paid: false, balance: 1000, used: 100 };
    const prisma: any = {
      installment: {
        findUnique: jest.fn().mockImplementation(async () => ({
          id: 'i1', transactionId: 't1', amount: 100, paid: state.paid, paidFromAccountId: state.paid ? 'acc-1' : null,
          transaction: { userId: 'u1', description: 'Tênis (1/3)', cardId },
        })),
        findMany: jest.fn().mockImplementation(async () => [
          { id: 'i1', transactionId: 't1', amount: 100, paid: state.paid, transaction: { userId: 'u1', cardId } },
        ]),
      },
      account: { findFirst: jest.fn().mockResolvedValue({ id: 'acc-1', userId: 'u1' }) },
      card: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', userId: 'u1' }) },
      transaction: { findMany: jest.fn().mockResolvedValue(credits) },
      $transaction: jest.fn(async (cb: (t: any) => unknown) => {
        // Rollback desfaz só o que ESTA transação fez (não o que a outra já gravou).
        const undo: (() => void)[] = [];
        const tx = {
          account: {
            update: jest.fn(async ({ data }: any) => {
              const delta = Number(data.currentBalance.increment ?? 0) - Number(data.currentBalance.decrement ?? 0);
              state.balance += delta;
              undo.push(() => { state.balance -= delta; });
            }),
          },
          card: {
            update: jest.fn(async ({ data }: any) => {
              const delta = data.usedLimit.increment;
              state.used += delta;
              undo.push(() => { state.used -= delta; });
            }),
          },
          transaction: { update: jest.fn(), updateMany: jest.fn() },
          installment: {
            updateMany: jest.fn(async ({ where, data }: any) => {
              if (where.paid !== undefined && where.paid !== state.paid) return { count: 0 };
              const previous = state.paid;
              state.paid = data.paid;
              undo.push(() => { state.paid = previous; });
              return { count: 1 };
            }),
            findUniqueOrThrow: jest.fn(async () => ({ id: 'i1', paid: state.paid })),
          },
        };
        try {
          return await cb(tx);
        } catch (error) {
          undo.reverse().forEach((revert) => revert());
          throw error;
        }
      }),
    };
    return { service: new CardsService(prisma), state };
  }

  it('duas requisições ao mesmo tempo debitam a conta uma vez só', async () => {
    const { service, state } = build();

    const results = await Promise.allSettled([
      service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any),
      service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(state.balance).toBe(900);
    expect(state.paid).toBe(true);
  });

  it('pagar em lote e pagar a fatura também não cobram duas vezes', async () => {
    const batch = build();
    await Promise.allSettled([
      batch.service.payInstallmentsBatch('u1', { installmentIds: ['i1'], accountId: 'acc-1' } as any),
      batch.service.payInstallmentsBatch('u1', { installmentIds: ['i1'], accountId: 'acc-1' } as any),
    ]);
    expect(batch.state.balance).toBe(900);

    const invoice = build();
    await Promise.allSettled([
      invoice.service.payInvoice('c1', 'u1', { accountId: 'acc-1', month: '2026-11' } as any),
      invoice.service.payInvoice('c1', 'u1', { accountId: 'acc-1', month: '2026-11' } as any),
    ]);
    expect(invoice.state.balance).toBe(900);
  });

  it('desfazer o pagamento duas vezes devolve o valor uma vez só', async () => {
    const { service, state } = build();
    await service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any);
    expect(state.balance).toBe(900);

    await Promise.allSettled([service.unpayInstallment('i1', 'u1'), service.unpayInstallment('i1', 'u1')]);

    expect(state.balance).toBe(1000);
    expect(state.paid).toBe(false);
  });

  it('pagar libera o limite que a parcela ocupava e desfazer volta a ocupar', async () => {
    const { service, state } = build();
    await service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any);
    expect(state.used).toBe(0);
    await service.unpayInstallment('i1', 'u1');
    expect(state.used).toBe(100);

    const batch = build();
    await batch.service.payInstallmentsBatch('u1', { installmentIds: ['i1'], accountId: 'acc-1' } as any);
    expect(batch.state.used).toBe(0);
  });

  it('duplo clique libera o limite uma vez só', async () => {
    const { service, state } = build();
    await Promise.allSettled([
      service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any),
      service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any),
    ]);
    expect(state.used).toBe(0);
  });

  it('pagar a fatura libera o valor líquido: o crédito já tinha liberado a parte dele', async () => {
    const { service, state } = build({ credits: [{ amount: -30 }] });
    state.used = 70; // parcela de 100 menos o crédito de 30 lançado antes
    await service.payInvoice('c1', 'u1', { accountId: 'acc-1', month: '2026-11' } as any);
    expect(state.balance).toBe(930);
    expect(state.used).toBe(0);
  });

  it('parcela fora do cartão não mexe em limite', async () => {
    const { service, state } = build({ cardId: null });
    await service.payInstallment('i1', 'u1', { accountId: 'acc-1' } as any);
    expect(state.balance).toBe(900);
    expect(state.used).toBe(100);
  });
});

describe('CardsService — editar e excluir compra com parcelas pagas', () => {
  // Compra de 300 em 3x feita em 05/11/2026; a 1ª já foi paga.
  function build({ paidCount = 1, used = 200, limit = 1000 } = {}) {
    const rows = [1, 2, 3].map((number) => ({
      id: `t${number}`,
      cardId: 'c1',
      amount: 100,
      date: new Date(2026, 9 + number, 17),
      purchaseDate: new Date(2026, 10, 5),
      installmentGroupId: 'g1',
      externalId: number === 1 ? 'pluggy:abc' : null,
      cardRecurringPurchaseId: null,
      installments: [{ number, amount: 100, paid: number <= paidCount, paidFromAccountId: number <= paidCount ? 'a1' : null }],
    }));
    const tx = {
      account: { update: jest.fn() },
      transaction: {
        update: jest.fn(),
        deleteMany: jest.fn(async ({ where }: any) => ({ count: where.id.in.length })),
        create: jest.fn(async ({ data }: any) => ({ id: 'novo', ...data })),
      },
      installment: { create: jest.fn(), updateMany: jest.fn() },
      card: { update: jest.fn() },
    };
    const prisma: any = {
      transaction: { findMany: jest.fn().mockResolvedValue(rows) },
      card: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', userId: 'u1', limitAmount: limit, usedLimit: used, closingDay: 10, dueDay: 17 }),
      },
      $transaction: jest.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    return { service: new CardsService(prisma), tx };
  }
  const dto = (over: any = {}) =>
    ({ description: 'Tênis', totalAmount: 300, installmentsCount: 3, purchaseDate: '2026-11-05', ...over }) as any;
  const created = (tx: any) =>
    tx.transaction.create.mock.calls.map(([{ data }]: any) => ({ description: data.description, amount: data.amount, date: data.date }));

  it('mudar só a descrição não apaga parcela, não devolve dinheiro e não mexe no limite', async () => {
    const { service, tx } = build();
    await service.updatePurchase('g1', 'u1', dto({ description: 'Tênis azul' }));
    expect(tx.transaction.deleteMany).not.toHaveBeenCalled();
    expect(tx.account.update).not.toHaveBeenCalled();
    expect(tx.card.update).not.toHaveBeenCalled();
    expect(tx.transaction.update.mock.calls.map(([a]: any) => a.data.description)).toEqual([
      'Tênis azul (1/3)', 'Tênis azul (2/3)', 'Tênis azul (3/3)',
    ]);
  });

  it('mudar o valor divide a diferença só entre as parcelas em aberto', async () => {
    const { service, tx } = build();
    await service.updatePurchase('g1', 'u1', dto({ totalAmount: 400 }));
    expect(tx.account.update).not.toHaveBeenCalled();
    expect(tx.transaction.deleteMany.mock.calls[0][0].where.id.in).toEqual(['t2', 't3']);
    expect(created(tx)).toEqual([
      { description: 'Tênis (2/3)', amount: 150, date: new Date(2026, 11, 17) },
      { description: 'Tênis (3/3)', amount: 150, date: new Date(2027, 0, 17) },
    ]);
    expect(tx.card.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { usedLimit: { increment: 100 } } });
  });

  it('mudar o número de parcelas renumera a paga sem mudar o valor dela', async () => {
    const { service, tx } = build();
    await service.updatePurchase('g1', 'u1', dto({ installmentsCount: 5 }));
    expect(created(tx).map((c: any) => [c.description, c.amount])).toEqual([
      ['Tênis (2/5)', 50], ['Tênis (3/5)', 50], ['Tênis (4/5)', 50], ['Tênis (5/5)', 50],
    ]);
    const paidUpdate = tx.transaction.update.mock.calls[0][0];
    expect(paidUpdate.where).toEqual({ id: 't1' });
    expect(paidUpdate.data.description).toBe('Tênis (1/5)');
    expect(paidUpdate.data).not.toHaveProperty('amount');
    expect(tx.installment.updateMany).toHaveBeenCalledWith({ where: { transactionId: 't1' }, data: { totalCount: 5 } });
    expect(tx.card.update).not.toHaveBeenCalled();
  });

  it('recusa total menor que o já pago e menos parcelas que as já pagas', async () => {
    const { service, tx } = build({ paidCount: 2, used: 100 });
    await expect(service.updatePurchase('g1', 'u1', dto({ totalAmount: 150 }))).rejects.toThrow('já pagas somam');
    await expect(service.updatePurchase('g1', 'u1', dto({ installmentsCount: 1 }))).rejects.toThrow('A parcela 2 já está paga');
    expect(tx.transaction.deleteMany).not.toHaveBeenCalled();
  });

  it('compra toda paga: valor novo sem parcela em aberto é recusado', async () => {
    const { service } = build({ paidCount: 3, used: 0 });
    await expect(service.updatePurchase('g1', 'u1', dto({ totalAmount: 400 }))).rejects.toThrow('Todas as parcelas já estão pagas');
  });

  it('para quando uma parcela é paga em outra aba durante a edição', async () => {
    const { service, tx } = build();
    tx.transaction.deleteMany.mockResolvedValueOnce({ count: 1 });
    await expect(service.updatePurchase('g1', 'u1', dto({ totalAmount: 400 }))).rejects.toThrow('acabou de ser alterada');
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('com o limite estourado ainda dá para diminuir a compra, mas não aumentar', async () => {
    const { service } = build({ used: 900, limit: 500 });
    await expect(service.updatePurchase('g1', 'u1', dto({ totalAmount: 250 }))).resolves.toBeDefined();
    await expect(service.updatePurchase('g1', 'u1', dto({ totalAmount: 400 }))).rejects.toThrow('Limite insuficiente');
  });

  it('excluir devolve a paga para a conta e só a parte em aberto para o limite', async () => {
    const { service, tx } = build();
    await service.deletePurchase('g1', 'u1');
    expect(tx.account.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { currentBalance: { increment: 100 } } });
    expect(tx.card.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { usedLimit: { increment: -200 } } });
  });
});
