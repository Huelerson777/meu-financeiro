import { Injectable } from '@nestjs/common';
import { paidAmount } from '../common/utils/paid-amount';
import { PrismaService } from '../common/prisma/prisma.service';
import { todayInBrazil } from '../common/utils/brazil-date';
import { parseDateOnly } from '../common/utils/date-only';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getSummary(userId: string, month?: number, year?: number) {
    const currentDate = new Date();
    const targetMonth = month ?? currentDate.getMonth() + 1;
    const targetYear = year ?? currentDate.getFullYear();

    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 1);
    const dateFilter = { gte: startDate, lt: endDate };

    // Busca as contas do tipo INVESTMENT para calcular aportes a partir de transações TRANSFER
    const investmentAccounts = await this.prisma.account.findMany({
      where: { userId, type: 'INVESTMENT', isArchived: false },
      select: { id: true },
    });
    const investmentAccountIds = investmentAccounts.map((a) => a.id);

    // Contas "de caixa" do dashboard (não-investimento, includeInDashboard) —
    // base pra reconstruir quanto sobrou em qualquer mês passado (ver
    // getCashBalanceAsOf).
    const cashAccounts = await this.prisma.account.findMany({
      where: { userId, isArchived: false, includeInDashboard: true, type: { not: 'INVESTMENT' } },
      select: { id: true, currentBalance: true },
    });
    const cashAccountIds = cashAccounts.map((a) => a.id);
    const cashCurrentTotal = cashAccounts.reduce((acc, a) => acc + Number(a.currentBalance), 0);

    const prevMonthDate = new Date(targetYear, targetMonth - 2, 1);
    const prevStartDate = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), 1);
    const prevEndDate = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 1);

    const [
      balanceAgg,
      { totalIncome: currentIncome, totalExpense: currentExpense },
      previousTotals,
      previousInvested,
      leftovers,
      previousLeftovers,
    ] = await Promise.all([
        // ITEM 1/6 - Saldo geral filtra por includeInDashboard
        this.prisma.account.aggregate({
          where: { userId, isArchived: false, includeInDashboard: true },
          _sum: { currentBalance: true },
        }),
        this.getIncomeExpenseTotals(userId, dateFilter, investmentAccountIds),
        // Totais do mês anterior, só pra comparação de variação (▲/▼) nos cards
        this.getIncomeExpenseTotals(userId, { gte: prevStartDate, lt: prevEndDate }, investmentAccountIds),
        // Investido no mês anterior, mesma lógica de comparação
        this.getInvestedAmount(userId, investmentAccountIds, prevStartDate, prevEndDate),
        // Sobras no fim do mês selecionado — reconstruído a partir do saldo
        // real de hoje (ver getCashBalanceAsOf), não zera a cada virada de mês.
        this.getCashBalanceAsOf(userId, cashAccountIds, cashCurrentTotal, endDate),
        // Mesmo cálculo no fim do mês anterior, pra comparação de variação
        this.getCashBalanceAsOf(userId, cashAccountIds, cashCurrentTotal, startDate),
      ]);

    // ITEM 2 — investido no mês: aportes via Transfer + ativos "já possuía"
    // registrados sem transferência (ver getInvestedAmount)
    const totalInvested = await this.getInvestedAmount(userId, investmentAccountIds, startDate, endDate);

    const currentBalance = Number(balanceAgg._sum.currentBalance ?? 0);
    const totalIncome = currentIncome;
    const totalExpense = currentExpense;

    // Variação percentual vs. mês anterior — usada nos cards do dashboard
    const pctChange = (current: number, previous: number): number | null => {
      if (previous === 0 && current === 0) return 0;
      if (previous <= 0) return null; // base zerada ou negativa: a porcentagem sairia sem sentido
      return Math.round(((current - previous) / previous) * 1000) / 10;
    };
    const comparison = {
      incomeChangePct: pctChange(totalIncome, previousTotals.totalIncome),
      expenseChangePct: pctChange(totalExpense, previousTotals.totalExpense),
      leftoversChangePct: pctChange(leftovers, previousLeftovers),
      investedChangePct: pctChange(totalInvested, previousInvested),
    };

    // ITEM 4 — Evolução anual com dados reais, buscando o ano inteiro
    const yearStart = new Date(targetYear, 0, 1);
    const yearEnd = new Date(targetYear + 1, 0, 1);

    const yearTransactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        status: 'PAID',
        cardId: null,
        date: { gte: yearStart, lt: yearEnd },
        type: { in: ['INCOME', 'EXPENSE'] },
        OR: [{ account: { includeInDashboard: true } }, { accountId: null }],
      },
      select: { amount: true, type: true, date: true },
    });

    // Parcelas de cartão pagas no ano — contam pelo mês em que foram
    // efetivamente pagas (paidAt), não pelo mês de vencimento na fatura.
    const yearCardInstallments = await this.prisma.installment.findMany({
      where: { paid: true, paidAt: { gte: yearStart, lt: yearEnd }, transaction: { userId, cardId: { not: null } } },
      select: { amount: true, creditApplied: true, paidAt: true },
    });

    const monthlyFlow = Array.from({ length: 12 }, (_, i) => ({
      month: new Date(targetYear, i).toLocaleString('pt-BR', { month: 'short' }),
      receitas: 0,
      despesas: 0,
      investido: 0,
    }));

    yearTransactions.forEach((t) => {
      const mIndex = t.date.getMonth();
      const val = Number(t.amount);
      if (t.type === 'INCOME') monthlyFlow[mIndex].receitas += val;
      if (t.type === 'EXPENSE') monthlyFlow[mIndex].despesas += val;
    });

    yearCardInstallments.forEach((i) => {
      monthlyFlow[i.paidAt!.getMonth()].despesas += paidAmount(i);
    });

    // Linha de Investido — aportes (Transfer) recebidos por contas INVESTMENT no
    // ano, mais ativos "já possuía" registrados sem transferência (contam pela
    // data de compra informada)
    if (investmentAccountIds.length > 0) {
      const yearTransfers = await this.prisma.transfer.findMany({
        where: { toId: { in: investmentAccountIds }, date: { gte: yearStart, lt: yearEnd } },
        select: { amount: true, date: true },
      });
      yearTransfers.forEach((t) => {
        monthlyFlow[t.date.getMonth()].investido += Number(t.amount);
      });
    }

    const yearStandalonePositions = await this.prisma.investment.findMany({
      where: { userId, transferId: null, startDate: { gte: yearStart, lt: yearEnd } },
      select: { quantity: true, averagePrice: true, startDate: true },
    });
    yearStandalonePositions.forEach((p) => {
      monthlyFlow[p.startDate!.getMonth()].investido += Number(p.quantity) * Number(p.averagePrice);
    });

    return {
      currentBalance,
      totalIncome,
      totalExpense,
      totalInvested,
      leftovers,
      monthlyFlow,
      comparison,
    };
  }

  /**
   * Investido num período: aportes via Transfer pra contas INVESTMENT, mais
   * ativos "já possuía" registrados sem transferência (ver
   * InvestmentsService.createPosition) — contam pela data de compra
   * informada (startDate), já que não passam pela tabela Transfer.
   */
  private async getInvestedAmount(
    userId: string,
    investmentAccountIds: string[],
    gte: Date,
    lt: Date,
  ): Promise<number> {
    if (investmentAccountIds.length === 0) return 0;

    const [transferAgg, standalonePositions] = await Promise.all([
      this.prisma.transfer.aggregate({
        where: { toId: { in: investmentAccountIds }, date: { gte, lt } },
        _sum: { amount: true },
      }),
      this.prisma.investment.findMany({
        where: { userId, transferId: null, startDate: { gte, lt } },
        select: { quantity: true, averagePrice: true },
      }),
    ]);

    const transferTotal = Number(transferAgg._sum.amount ?? 0);
    const positionsTotal = standalonePositions.reduce(
      (acc, p) => acc + Number(p.quantity) * Number(p.averagePrice),
      0,
    );
    return transferTotal + positionsTotal;
  }

  /**
   * Reconstrói o saldo somado das contas de caixa do dashboard (não-
   * investimento) num ponto no passado: parte do saldo real de HOJE
   * (currentBalance, sempre correto — mantido pelo próprio app a cada
   * receita, despesa, transferência ou pagamento de fatura) e desfaz o
   * efeito líquido de tudo que aconteceu DEPOIS do corte.
   *
   * Evita reconstruir a partir de somas de receita/despesa/investido mês a
   * mês: essa soma diverge da realidade quando há transferências entre
   * contas ou despesas pagas direto de uma conta de investimento, porque
   * nem todo evento que muda o saldo de uma conta é uma transação do tipo
   * INCOME/EXPENSE. Partir do saldo real elimina essa categoria de erro.
   */
  private async getCashBalanceAsOf(
    userId: string,
    cashAccountIds: string[],
    cashCurrentTotal: number,
    cutoff: Date,
  ): Promise<number> {
    if (cashAccountIds.length === 0) return 0;

    const [txAfter, installmentsAfter, transfersAfter] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          userId,
          status: 'PAID',
          cardId: null,
          // Parcela paga (inclusive fora do cartão) já entra pela consulta de installments abaixo.
          isInstallment: false,
          type: { in: ['INCOME', 'EXPENSE'] },
          accountId: { in: cashAccountIds },
          date: { gte: cutoff },
        },
        select: { amount: true, type: true },
      }),
      // Parcelas de cartão pagas a partir de uma conta de caixa também saem
      // do saldo dela, mesmo a compra em si não tendo accountId.
      this.prisma.installment.findMany({
        where: { paid: true, paidFromAccountId: { in: cashAccountIds }, paidAt: { gte: cutoff } },
        select: { amount: true, creditApplied: true },
      }),
      // Transferências que cruzam a fronteira do conjunto de contas de caixa
      // (pra dentro soma, pra fora subtrai; entre duas contas de caixa se
      // cancela, como deve ser — não muda o total do conjunto).
      this.prisma.transfer.findMany({
        where: {
          OR: [{ fromId: { in: cashAccountIds } }, { toId: { in: cashAccountIds } }],
          date: { gte: cutoff },
        },
        select: { fromId: true, toId: true, amount: true },
      }),
    ]);

    const cashSet = new Set(cashAccountIds);
    let effectAfter = txAfter.reduce(
      (acc, t) => acc + (t.type === 'INCOME' ? Number(t.amount) : -Number(t.amount)),
      0,
    );
    effectAfter -= installmentsAfter.reduce((acc, i) => acc + paidAmount(i), 0);
    transfersAfter.forEach((t) => {
      const amount = Number(t.amount);
      if (cashSet.has(t.toId)) effectAfter += amount;
      if (cashSet.has(t.fromId)) effectAfter -= amount;
    });

    return cashCurrentTotal - effectAfter;
  }

  /**
   * Soma receitas/despesas pagas num período, com o mesmo critério de
   * inclusão usado no card "Despesas do mês" (respeita includeInDashboard e
   * exclui aportes em contas de investimento — de forma NULL-safe, já que
   * compras de cartão não têm accountId).
   *
   * Compras de cartão (cardId != null) não entram pela data da transação —
   * essa data é o vencimento da parcela na fatura, não quando o dinheiro
   * realmente saiu da conta. Elas contam pra este período pela data em que a
   * parcela foi efetivamente paga (installment.paidAt), já que é possível
   * pagar uma parcela antes da fatura fechar.
   */
  private async getIncomeExpenseTotals(
    userId: string,
    dateFilter: { gte: Date; lt: Date },
    investmentAccountIds: string[],
  ) {
    const [incomeAgg, nonCardExpenseAgg, cardExpenseAgg] = await Promise.all([
      this.prisma.transaction.aggregate({
        where: { userId, type: 'INCOME', status: 'PAID', date: dateFilter, account: { includeInDashboard: true } },
        _sum: { amount: true },
      }),
      this.prisma.transaction.aggregate({
        where: {
          userId,
          type: 'EXPENSE',
          status: 'PAID',
          cardId: null,
          date: dateFilter,
          AND: [
            { OR: [{ account: { includeInDashboard: true } }, { accountId: null }] },
            investmentAccountIds.length > 0
              ? { OR: [{ accountId: null }, { accountId: { notIn: investmentAccountIds } }] }
              : {},
          ],
        },
        _sum: { amount: true },
      }),
      this.prisma.installment.aggregate({
        where: { paid: true, paidAt: dateFilter, transaction: { userId, cardId: { not: null } } },
        _sum: { amount: true, creditApplied: true },
      }),
    ]);

    return {
      totalIncome: Number(incomeAgg._sum.amount ?? 0),
      totalExpense: Number(nonCardExpenseAgg._sum.amount ?? 0) + paidAmount(cardExpenseAgg._sum),
    };
  }

  // ITEM 4 — endpoint separado para evolução anual (mantido compatível)
  async getMonthlyFlow(userId: string, year?: number) {
    const targetYear = year ?? new Date().getFullYear();
    const yearStart = new Date(targetYear, 0, 1);
    const yearEnd = new Date(targetYear + 1, 0, 1);

    const investmentAccounts = await this.prisma.account.findMany({
      where: { userId, type: 'INVESTMENT', isArchived: false },
      select: { id: true },
    });
    const investmentAccountIds = investmentAccounts.map((a) => a.id);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        status: 'PAID',
        cardId: null,
        date: { gte: yearStart, lt: yearEnd },
        type: { in: ['INCOME', 'EXPENSE'] },
        OR: [{ account: { includeInDashboard: true } }, { accountId: null }],
      },
      select: { amount: true, type: true, date: true },
    });

    // Parcelas de cartão pagas no ano — contam pelo mês em que foram
    // efetivamente pagas (paidAt), não pelo mês de vencimento na fatura.
    const cardInstallments = await this.prisma.installment.findMany({
      where: { paid: true, paidAt: { gte: yearStart, lt: yearEnd }, transaction: { userId, cardId: { not: null } } },
      select: { amount: true, creditApplied: true, paidAt: true },
    });

    const monthlyFlow = Array.from({ length: 12 }, (_, i) => ({
      month: new Date(targetYear, i).toLocaleString('pt-BR', { month: 'short' }),
      receitas: 0,
      despesas: 0,
      investido: 0,
    }));

    transactions.forEach((t) => {
      const mIndex = t.date.getMonth();
      const val = Number(t.amount);
      if (t.type === 'INCOME') monthlyFlow[mIndex].receitas += val;
      if (t.type === 'EXPENSE') monthlyFlow[mIndex].despesas += val;
    });

    cardInstallments.forEach((i) => {
      monthlyFlow[i.paidAt!.getMonth()].despesas += paidAmount(i);
    });

    if (investmentAccountIds.length > 0) {
      const transfers = await this.prisma.transfer.findMany({
        where: { toId: { in: investmentAccountIds }, date: { gte: yearStart, lt: yearEnd } },
        select: { amount: true, date: true },
      });
      transfers.forEach((t) => {
        monthlyFlow[t.date.getMonth()].investido += Number(t.amount);
      });
    }

    const standalonePositions = await this.prisma.investment.findMany({
      where: { userId, transferId: null, startDate: { gte: yearStart, lt: yearEnd } },
      select: { quantity: true, averagePrice: true, startDate: true },
    });
    standalonePositions.forEach((p) => {
      monthlyFlow[p.startDate!.getMonth()].investido += Number(p.quantity) * Number(p.averagePrice);
    });

    return monthlyFlow;
  }

  // ITEM 7 — Despesas por categoria com nome e cor
  async getExpensesByCategory(userId: string, month?: number, year?: number) {
    const currentDate = new Date();
    const targetMonth = month ?? currentDate.getMonth() + 1;
    const targetYear = year ?? currentDate.getFullYear();
    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 1);

    const [grouped, cardInstallments] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          type: 'EXPENSE',
          status: 'PAID',
          cardId: null,
          date: { gte: startDate, lt: endDate },
          categoryId: { not: null },
          OR: [{ account: { includeInDashboard: true } }, { accountId: null }],
        },
        _sum: { amount: true },
      }),
      // Parcelas de cartão pagas no mês — contam pela data em que foram
      // efetivamente pagas (paidAt), não pelo vencimento na fatura.
      this.prisma.installment.findMany({
        where: {
          paid: true,
          paidAt: { gte: startDate, lt: endDate },
          transaction: { userId, cardId: { not: null }, categoryId: { not: null } },
        },
        select: { amount: true, creditApplied: true, transaction: { select: { categoryId: true } } },
      }),
    ]);

    const totals = new Map<string, number>();
    grouped.forEach((g) => totals.set(g.categoryId!, (totals.get(g.categoryId!) ?? 0) + Number(g._sum.amount ?? 0)));
    cardInstallments.forEach((i) => {
      const categoryId = i.transaction.categoryId!;
      totals.set(categoryId, (totals.get(categoryId) ?? 0) + paidAmount(i));
    });

    if (totals.size === 0) return [];

    const categoryIds = Array.from(totals.keys());

    const categories = await this.prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true, color: true, icon: true },
    });

    const catMap = new Map(categories.map((c) => [c.id, c]));

    return Array.from(totals.entries())
      .map(([categoryId, total]) => {
        const cat = catMap.get(categoryId);
        return {
          categoryId,
          name: cat?.name ?? 'Sem categoria',
          color: cat?.color ?? '#64748B',
          icon: cat?.icon ?? 'tag',
          total,
        };
      })
      .sort((a, b) => b.total - a.total);
  }

  /**
   * Despesas pagas no mês SEM categoria — é a diferença entre o "pago no mês"
   * (cards) e a soma do gráfico por categoria. Usa os mesmos filtros de
   * getIncomeExpenseTotals pra que a soma da lista feche com essa diferença.
   * Parcelas de cartão carregam o id da compra (a categoria é da compra).
   */
  async getUncategorizedExpenses(userId: string, month?: number, year?: number) {
    const now = new Date();
    const targetMonth = month ?? now.getMonth() + 1;
    const targetYear = year ?? now.getFullYear();
    const dateFilter = { gte: new Date(targetYear, targetMonth - 1, 1), lt: new Date(targetYear, targetMonth, 1) };

    const investmentAccounts = await this.prisma.account.findMany({
      where: { userId, type: 'INVESTMENT', isArchived: false },
      select: { id: true },
    });
    const investmentAccountIds = investmentAccounts.map((a) => a.id);

    const [transactions, installments] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          userId,
          type: 'EXPENSE',
          status: 'PAID',
          cardId: null,
          categoryId: null,
          date: dateFilter,
          AND: [
            { OR: [{ account: { includeInDashboard: true } }, { accountId: null }] },
            investmentAccountIds.length > 0
              ? { OR: [{ accountId: null }, { accountId: { notIn: investmentAccountIds } }] }
              : {},
          ],
        },
        select: { id: true, description: true, amount: true, date: true, account: { select: { name: true } } },
      }),
      this.prisma.installment.findMany({
        where: {
          paid: true,
          paidAt: dateFilter,
          transaction: { userId, cardId: { not: null }, categoryId: null },
        },
        select: {
          id: true,
          amount: true,
          creditApplied: true,
          paidAt: true,
          number: true,
          transaction: { select: { id: true, description: true, card: { select: { name: true } } } },
        },
      }),
    ]);

    const items = [
      ...transactions.map((t) => ({
        id: t.id,
        transactionId: t.id,
        kind: 'transaction' as const,
        description: t.description,
        amount: Number(t.amount),
        date: t.date,
        source: t.account?.name ?? 'Sem conta',
      })),
      ...installments.map((i) => ({
        id: i.id,
        transactionId: i.transaction.id,
        kind: 'installment' as const,
        description: i.transaction.description,
        amount: paidAmount(i),
        date: i.paidAt!,
        source: i.transaction.card?.name ?? 'Cartão',
      })),
    ].sort((a, b) => b.date.getTime() - a.date.getTime());

    return {
      total: items.reduce((s, i) => s + i.amount, 0),
      items,
    };
  }

  async getUpcomingBills(userId: string) {
    return this.prisma.transaction.findMany({
      // isInstallment: false — parcelas (cartão ou fora dele) já têm sua
      // própria representação via Installment, não entram aqui.
      where: { userId, type: 'EXPENSE', status: 'PENDING', isInstallment: false },
      orderBy: { date: 'asc' },
      take: 5,
      include: { category: true, account: true },
    });
  }

  /**
   * Painel "Pago x Em Aberto": totais pagos/pendentes do mês e a lista de
   * itens em aberto — transações INCOME/EXPENSE com status PENDING mais
   * parcelas de cartão ainda não marcadas como pagas, ambas vencendo no
   * mês/ano selecionado. No mês atual, o que ficou em aberto de meses
   * anteriores vem à parte (previousOpenItems): continua visível na virada do
   * mês sem entrar nos totais deste mês.
   */
  async getPaymentsStatus(userId: string, month?: number, year?: number) {
    const currentDate = new Date();
    const targetMonth = month ?? currentDate.getMonth() + 1;
    const targetYear = year ?? currentDate.getFullYear();
    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 1);
    // Hoje no Brasil: o servidor roda em UTC e, depois das 21h, já marcaria como
    // atrasado o que vence hoje (e viraria o mês antes da hora).
    const today = parseDateOnly(todayInBrazil());
    const isCurrentMonth = today >= startDate && today < endDate;
    const openRange = isCurrentMonth ? { lt: endDate } : { gte: startDate, lt: endDate };

    const [paidAgg, paidCardAgg, pendingTransactions, openInstallments] = await Promise.all([
      // Compras de cartão ficam de fora daqui (cardId: null) — a data delas é
      // o vencimento na fatura, não quando o pagamento saiu da conta. Ver
      // paidCardAgg logo abaixo, que soma pela data real do pagamento.
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: {
          userId,
          status: 'PAID',
          cardId: null,
          date: { gte: startDate, lt: endDate },
          type: { in: ['INCOME', 'EXPENSE'] },
        },
        _sum: { amount: true },
      }),
      // Parcelas de cartão pagas neste mês, pela data real do pagamento
      // (paidAt) — uma parcela pode ser paga antes da fatura fechar.
      this.prisma.installment.aggregate({
        where: { paid: true, paidAt: { gte: startDate, lt: endDate }, transaction: { userId, cardId: { not: null } } },
        _sum: { amount: true, creditApplied: true },
      }),
      // isInstallment: false aqui pra não duplicar: compras parceladas
      // pendentes (de cartão ou fora dele) já vêm com todos os detalhes
      // (parcela X/Y, conta de onde saiu ao pagar etc.) via openInstallments.
      this.prisma.transaction.findMany({
        where: {
          userId,
          status: 'PENDING',
          date: openRange,
          type: { in: ['INCOME', 'EXPENSE'] },
          cardId: null,
          isInstallment: false,
        },
        include: { account: { select: { name: true } }, category: { select: { name: true, color: true } } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.installment.findMany({
        where: {
          paid: false,
          dueDate: openRange,
          transaction: { userId },
        },
        include: {
          transaction: {
            select: {
              description: true,
              cardId: true,
              card: { select: { name: true, color: true, paymentAccountId: true } },
              category: { select: { name: true, color: true } },
            },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);

    const paidExpenseTotal =
      Number(paidAgg.find((g) => g.type === 'EXPENSE')?._sum.amount ?? 0) + paidAmount(paidCardAgg._sum);
    const paidIncomeTotal = Number(paidAgg.find((g) => g.type === 'INCOME')?._sum.amount ?? 0);

    const pendingItems = pendingTransactions.map((t) => ({
      id: t.id,
      kind: 'transaction' as const,
      isRecurring: t.recurringBillId != null,
      type: t.type,
      description: t.description,
      amount: Number(t.amount),
      dueDate: t.date,
      source: t.account?.name ?? '—',
      // Conta já escolhida no lançamento — vem marcada ao pagar/receber
      accountId: t.accountId,
      category: t.category,
      isOverdue: t.date < today,
    }));

    const creditCovered = await this.invoicesCoveredByCredit(userId, openInstallments, startDate);
    const installmentItems = openInstallments.filter((i) => !creditCovered.has(i.id)).map((i) => ({
      id: i.id,
      kind: 'installment' as const,
      type: 'EXPENSE' as const,
      description: `${i.transaction.description.replace(/\s\(\d+\/\d+\)$/, '')} (parcela ${i.number}/${i.totalCount})`,
      amount: Number(i.amount),
      dueDate: i.dueDate,
      source: i.transaction.card?.name ?? '—',
      // Conta vinculada ao cartão (pagamento padrão da fatura), se houver
      accountId: i.transaction.card?.paymentAccountId ?? null,
      category: i.transaction.category,
      isOverdue: i.dueDate < today,
    }));

    const allOpen = [...pendingItems, ...installmentItems].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
    const openItems = allOpen.filter((i) => i.dueDate >= startDate);
    const previousOpenItems = allOpen.filter((i) => i.dueDate < startDate);

    const sumOf = (items: typeof allOpen, type: 'INCOME' | 'EXPENSE') =>
      items.filter((i) => i.type === type).reduce((acc, i) => acc + i.amount, 0);
    const openExpenseTotal = sumOf(openItems, 'EXPENSE');
    const openIncomeTotal = sumOf(openItems, 'INCOME');

    return {
      paidExpenseTotal,
      paidIncomeTotal,
      openExpenseTotal,
      openIncomeTotal,
      openItems,
      previousOpenItems,
    };
  }

  /**
   * Parcelas de faturas anteriores a `before` que um crédito/estorno já cobriu
   * por inteiro: ficam sem o "pago", mas não há o que pagar (mesma regra da
   * lista de cartões, ver CardsService.findAll).
   */
  private async invoicesCoveredByCredit(
    userId: string,
    openInstallments: { id: string; amount: unknown; dueDate: Date; transaction: { cardId: string | null } }[],
    before: Date,
  ): Promise<Set<string>> {
    const previous = openInstallments.filter((i) => i.transaction.cardId && i.dueDate < before);
    if (previous.length === 0) return new Set();

    const cardId = { in: [...new Set(previous.map((i) => i.transaction.cardId!))] };
    const [credits, consumed] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { userId, cardId, isInstallment: false, amount: { lt: 0 }, date: { lt: before } },
        select: { cardId: true, date: true, amount: true },
      }),
      // O que já abateu parcelas pagas não cobre mais nada.
      this.prisma.installment.findMany({
        where: { paid: true, creditApplied: { gt: 0 }, dueDate: { lt: before }, transaction: { userId, cardId } },
        select: { creditApplied: true, dueDate: true, transaction: { select: { cardId: true } } },
      }),
    ]);
    const invoiceKey = (cardId: string, date: Date) => `${cardId}:${date.getFullYear()}-${date.getMonth()}`;
    const balance = new Map<string, number>();
    const add = (key: string, amount: number) => balance.set(key, (balance.get(key) ?? 0) + amount);
    previous.forEach((i) => add(invoiceKey(i.transaction.cardId!, i.dueDate), Number(i.amount)));
    credits.forEach((t) => add(invoiceKey(t.cardId!, t.date), Number(t.amount)));
    consumed.forEach((i) => add(invoiceKey(i.transaction.cardId!, i.dueDate), Number(i.creditApplied)));

    return new Set(
      previous
        .filter((i) => balance.get(invoiceKey(i.transaction.cardId!, i.dueDate))! < 0.005)
        .map((i) => i.id),
    );
  }

  /**
   * Patrimônio total (soma de todas as contas não arquivadas, incluindo
   * investimentos) no fim de cada um dos últimos N meses. Como não guardamos
   * snapshot histórico de saldo, reconstrói cada ponto partindo do saldo
   * atual e revertendo o efeito líquido de tudo que aconteceu depois dele.
   * Transferências entre contas próprias não entram — o efeito se cancela
   * (débito de um lado, crédito do outro), então não mudam o total.
   */
  async getNetWorthTrend(userId: string, months = 12) {
    const accounts = await this.prisma.account.findMany({
      where: { userId, isArchived: false },
      select: { id: true, currentBalance: true },
    });
    const accountIds = accounts.map((a) => a.id);
    const currentTotal = accounts.reduce((acc, a) => acc + Number(a.currentBalance), 0);

    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const [incomeExpense, cardPayments] = accountIds.length === 0
      ? [[], []]
      : await Promise.all([
          this.prisma.transaction.findMany({
            where: {
              userId,
              status: 'PAID',
              type: { in: ['INCOME', 'EXPENSE'] },
              accountId: { in: accountIds },
              // Parcela paga já entra pela consulta de installments abaixo.
              isInstallment: false,
              date: { gte: rangeStart },
            },
            select: { amount: true, type: true, date: true },
          }),
          this.prisma.installment.findMany({
            where: { paidFromAccountId: { in: accountIds }, paidAt: { gte: rangeStart } },
            select: { amount: true, creditApplied: true, paidAt: true },
          }),
        ]);

    const points = Array.from({ length: months }, (_, i) => {
      const offset = months - 1 - i;
      const monthDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - offset + 1, 0, 23, 59, 59, 999);

      const effectAfter =
        incomeExpense
          .filter((t) => t.date > monthEnd)
          .reduce((acc, t) => acc + (t.type === 'INCOME' ? Number(t.amount) : -Number(t.amount)), 0) +
        cardPayments.filter((p) => p.paidAt! > monthEnd).reduce((acc, p) => acc - paidAmount(p), 0);

      return {
        key: `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`,
        month: monthDate.toLocaleString('pt-BR', { month: 'short' }),
        netWorth: Math.round((currentTotal - effectAfter) * 100) / 100,
      };
    });

    return points;
  }

  /**
   * Resumo de metas pro widget do dashboard: progresso geral e as metas
   * mais recentes, cada uma com seu percentual individual.
   *
   * Só metas em andamento: uma meta concluída (guardado ≥ alvo, mesma regra
   * da tela de Metas) sai da lista e do progresso geral — senão ela ficava no
   * Início para sempre. Elas continuam na tela de Metas; aqui só a contagem
   * (completedCount).
   */
  async getGoalsSummary(userId: string) {
    const all = await this.prisma.goal.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
    const goals = all.filter((g) => Number(g.currentAmount) < Number(g.targetAmount));

    const totalTarget = goals.reduce((acc, g) => acc + Number(g.targetAmount), 0);
    const totalCurrent = goals.reduce((acc, g) => acc + Number(g.currentAmount), 0);

    return {
      count: goals.length,
      completedCount: all.length - goals.length,
      totalTarget,
      totalCurrent,
      overallProgress: totalTarget > 0 ? Math.round((totalCurrent / totalTarget) * 1000) / 10 : 0,
      goals: goals.slice(0, 4).map((g) => {
        const target = Number(g.targetAmount);
        const current = Number(g.currentAmount);
        return {
          id: g.id,
          name: g.name,
          currentAmount: current,
          targetAmount: target,
          progress: target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0,
          deadline: g.deadline,
        };
      }),
    };
  }
}