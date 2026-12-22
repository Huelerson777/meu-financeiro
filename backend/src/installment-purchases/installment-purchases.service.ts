import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma/prisma.service';
import { toDateOnly } from '../common/utils/date-only';
import { CreateInstallmentPurchaseDto } from './dto/create-installment-purchase.dto';

/**
 * Compras/financiamentos parcelados fora do cartão (ex: boleto do carro,
 * consórcio, financiamento de imóvel) — reaproveita a mesma estrutura de
 * Transaction + Installment já usada pelas compras de cartão (ver
 * CardsService.createPurchase), só que sem cardId e sem limite de crédito:
 * cada parcela é uma Transaction EXPENSE própria (cardId null), com uma
 * Installment associada que controla se já foi paga e de qual conta saiu.
 */
@Injectable()
export class InstallmentPurchasesService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateInstallmentPurchaseDto) {
    this.assertStartInstallment(dto);
    if (dto.categoryId) await this.ensureCategoryOwnership(dto.categoryId, userId);
    if (dto.accountId) await this.ensureAccountOwnership(dto.accountId, userId);

    const installmentGroupId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const transactions = await this.createInstallments(tx, userId, dto, installmentGroupId);
      return { installmentGroupId, transactions };
    });
  }

  /**
   * Edita um parcelamento. As parcelas já pagas continuam pagas, com o mesmo
   * valor, vencimento e conta (só acompanham descrição, categoria e o "de N").
   * As em aberto são recriadas a partir da parcela inicial informada, com o
   * valor e o vencimento novos.
   */
  async update(installmentGroupId: string, userId: string, dto: CreateInstallmentPurchaseDto) {
    this.assertStartInstallment(dto);

    const existing = await this.prisma.transaction.findMany({
      where: { installmentGroupId, userId, cardId: null },
      include: { installments: true },
    });
    if (existing.length === 0) throw new NotFoundException('Parcelamento não encontrado');

    if (dto.categoryId) await this.ensureCategoryOwnership(dto.categoryId, userId);
    if (dto.accountId) await this.ensureAccountOwnership(dto.accountId, userId);

    const paid = existing.filter((t) => t.installments[0]?.paid);
    const open = existing.filter((t) => !t.installments[0]?.paid);
    const paidNumbers = new Set(paid.map((t) => t.installments[0].number));
    const lastPaid = Math.max(0, ...paidNumbers);
    if (lastPaid > dto.totalInstallments) {
      throw new BadRequestException(
        `A parcela ${lastPaid} já está paga, então o parcelamento precisa ter pelo menos ${lastPaid} parcelas.`,
      );
    }

    // Se o vencimento não mudou, cada parcela em aberto mantém o seu: recalcular
    // a partir de 28/fev faria um parcelamento do dia 31 passar a vencer no 28.
    const startNumber = dto.startInstallment ?? 1;
    const first = open.find((t) => t.installments[0]?.number === startNumber);
    const sameSchedule = first != null && toDateOnly(first.date) === dto.firstDueDate.slice(0, 10);
    const currentDueDates = new Map(
      sameSchedule ? open.map((t) => [t.installments[0]?.number, t.date] as const) : [],
    );
    const rows = this.buildSchedule(dto)
      .filter((r) => !paidNumbers.has(r.number))
      .map((r) => ({ ...r, dueDate: currentDueDates.get(r.number) ?? r.dueDate }));

    return this.prisma.$transaction(
      async (tx) => {
        // Uma parcela paga em outra aba no meio da edição não pode ser apagada:
        // a contagem não fecha e nada é gravado.
        const removed = await tx.transaction.deleteMany({
          where: { id: { in: open.map((t) => t.id) }, userId, installments: { none: { paid: true } } },
        });
        if (removed.count !== open.length) {
          throw new BadRequestException('Este parcelamento acabou de ser alterado. Atualize a tela e confira.');
        }

        for (const t of paid) {
          await tx.transaction.update({
            where: { id: t.id },
            data: {
              description: `${dto.description} (${t.installments[0].number}/${dto.totalInstallments})`,
              categoryId: dto.categoryId ?? null,
            },
          });
        }
        await tx.installment.updateMany({
          where: { transactionId: { in: paid.map((t) => t.id) } },
          data: { totalCount: dto.totalInstallments },
        });

        const transactions = await this.createInstallments(tx, userId, dto, installmentGroupId, rows);
        return { installmentGroupId, transactions };
      },
      { timeout: 30_000 },
    );
  }

  /** Número e vencimento de cada parcela, da inicial até a última. */
  private buildSchedule(dto: CreateInstallmentPurchaseDto) {
    const startInstallment = dto.startInstallment ?? 1;
    const firstDueDate = this.parseDateOnly(dto.firstDueDate);

    const rows: { id: string; number: number; dueDate: Date }[] = [];
    for (let number = startInstallment; number <= dto.totalInstallments; number++) {
      rows.push({ id: randomUUID(), number, dueDate: this.addMonths(firstDueDate, number - startInstallment) });
    }
    return rows;
  }

  private assertStartInstallment(dto: CreateInstallmentPurchaseDto) {
    const startInstallment = dto.startInstallment ?? 1;
    if (startInstallment > dto.totalInstallments) {
      throw new BadRequestException('A parcela inicial não pode ser maior que o total de parcelas');
    }
  }

  /**
   * Cria as N parcelas em duas chamadas em lote (createMany) em vez de N
   * pares sequenciais de create() — com financiamentos longos (ex: 48-60x)
   * o loop antigo fazia dezenas de round-trips ao banco dentro de uma única
   * transação interativa, o que na latência real do Render->Neon estourava
   * o timeout padrão do Prisma (5s) e derrubava a operação inteira com
   * "Transaction not found" mesmo sem nada de errado com os dados.
   * Os ids são gerados aqui pra poder linkar Installment.transactionId sem
   * precisar do retorno de cada create individual.
   */
  private async createInstallments(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateInstallmentPurchaseDto,
    installmentGroupId: string,
    rows = this.buildSchedule(dto),
  ) {
    await tx.transaction.createMany({
      data: rows.map((r) => ({
        id: r.id,
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        type: 'EXPENSE' as const,
        status: 'PENDING' as const,
        description: `${dto.description} (${r.number}/${dto.totalInstallments})`,
        amount: dto.installmentAmount,
        date: r.dueDate,
        isInstallment: true,
        installmentGroupId,
      })),
    });

    await tx.installment.createMany({
      data: rows.map((r) => ({
        transactionId: r.id,
        number: r.number,
        totalCount: dto.totalInstallments,
        amount: dto.installmentAmount,
        dueDate: r.dueDate,
        paid: false,
      })),
    });

    return rows.map((r) => r.id);
  }

  /**
   * Lista todos os parcelamentos do usuário, agrupados por installmentGroupId
   * — cada grupo com a descrição, progresso (pagas/total) e a lista de
   * parcelas.
   */
  async findAll(userId: string) {
    const transactions = await this.prisma.transaction.findMany({
      where: { userId, isInstallment: true, cardId: null, installmentGroupId: { not: null } },
      include: {
        category: { select: { name: true, color: true } },
        account: { select: { name: true } },
        installments: {
          select: { id: true, number: true, totalCount: true, amount: true, dueDate: true, paid: true, paidAt: true },
        },
      },
      orderBy: [{ date: 'asc' }],
    });

    const groups = new Map<string, any>();
    transactions.forEach((t) => {
      const groupId = t.installmentGroupId!;
      const installment = t.installments[0];
      if (!groups.has(groupId)) {
        groups.set(groupId, {
          installmentGroupId: groupId,
          description: t.description.replace(/\s\(\d+\/\d+\)$/, ''),
          category: t.category,
          categoryId: t.categoryId,
          account: t.account,
          accountId: t.accountId,
          totalCount: installment?.totalCount ?? 0,
          installmentAmount: Number(t.amount),
          items: [],
        });
      }
      groups.get(groupId).items.push({
        transactionId: t.id,
        installmentId: installment?.id ?? null,
        number: installment?.number ?? null,
        amount: Number(t.amount),
        dueDate: t.date,
        paid: installment?.paid ?? false,
        paidAt: installment?.paidAt ?? null,
      });
    });

    return Array.from(groups.values()).map((g) => {
      // Parcela sem registro aqui foi paga fora do sistema (ex: começou a
      // acompanhar na 5ª): conta como paga. Por isso o progresso sai do que
      // ainda está em aberto.
      const paidCount = g.totalCount - g.items.filter((i: any) => !i.paid).length;
      const nextOpen = g.items.find((i: any) => !i.paid) ?? null;
      return {
        ...g,
        paidCount,
        remainingCount: g.totalCount - paidCount,
        nextDueDate: nextOpen?.dueDate ?? null,
      };
    });
  }

  /**
   * Exclui todas as parcelas em aberto e já pagas de um parcelamento.
   * Parcelas já pagas têm o valor devolvido pra conta de onde saiu, já que a
   * exclusão remove o registro por completo (não é só "pausar").
   */
  async remove(installmentGroupId: string, userId: string) {
    const transactions = await this.prisma.transaction.findMany({
      where: { installmentGroupId, userId, cardId: null },
      include: { installments: true },
    });
    if (transactions.length === 0) throw new NotFoundException('Parcelamento não encontrado');

    const refunds = new Map<string, number>();
    transactions.forEach((t) => {
      const installment = t.installments[0];
      if (installment?.paid && installment.paidFromAccountId) {
        refunds.set(
          installment.paidFromAccountId,
          (refunds.get(installment.paidFromAccountId) ?? 0) + Number(installment.amount),
        );
      }
    });

    await this.prisma.$transaction(async (tx) => {
      for (const [accountId, amount] of refunds) {
        await tx.account.update({ where: { id: accountId }, data: { currentBalance: { increment: amount } } });
      }
      await tx.transaction.deleteMany({ where: { installmentGroupId, userId } });
    });

    return { deleted: transactions.length };
  }

  // Pagar/desfazer pagamento de uma parcela reaproveita o endpoint já
  // genérico do módulo de cartões (CardsService.payInstallment/unpayInstallment
  // não têm nenhuma dependência de cardId — o Dashboard já usa exatamente o
  // mesmo endpoint pra pagar parcelas de card e de fora do card).

  private async ensureCategoryOwnership(categoryId: string, userId: string) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!category) throw new ForbiddenException('Categoria não encontrada ou não pertence ao usuário');
  }

  private async ensureAccountOwnership(accountId: string, userId: string) {
    const account = await this.prisma.account.findFirst({ where: { id: accountId, userId } });
    if (!account) throw new ForbiddenException('Conta não encontrada ou não pertence ao usuário');
  }

  private addMonths(date: Date, months: number): Date {
    // Dia 31 + 1 mês não pode virar 03/mar: limita ao último dia do mês-alvo.
    // Sempre parte da data original (não da parcela anterior), então 31/jan
    // gera 28/fev e volta a 31/mar.
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
    return target;
  }

  /**
   * Converte um "YYYY-MM-DD" pro dia local certo (ver mesma função em
   * CardsService — new Date('YYYY-MM-DD') é UTC e troca o dia em fusos
   * negativos).
   */
  private parseDateOnly(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return new Date(value);
    const [, year, month, day] = match;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  }
}
