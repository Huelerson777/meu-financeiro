import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreateRecurringBillDto } from './dto/create-recurring-bill.dto';
import { UpdateRecurringBillDto } from './dto/update-recurring-bill.dto';
import { monthKey, nameScore } from './recurring-match';
import { KeyedSingleFlight } from '../common/utils/single-flight';

@Injectable()
export class RecurringBillsService {
  private readonly syncFlight = new KeyedSingleFlight<{ generated: number }>();

  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.recurringBill.findMany({
      where: { userId },
      include: { category: { select: { name: true, color: true } }, account: { select: { name: true } } },
      orderBy: [{ isActive: 'desc' }, { description: 'asc' }],
    });
  }

  async create(userId: string, dto: CreateRecurringBillDto) {
    if (dto.categoryId) await this.ensureCategoryOwnership(dto.categoryId, userId);
    if (dto.accountId) await this.ensureAccountOwnership(dto.accountId, userId);

    return this.prisma.recurringBill.create({
      data: {
        userId,
        description: dto.description,
        categoryId: dto.categoryId,
        accountId: dto.accountId,
        defaultAmount: dto.defaultAmount,
        dueDay: dto.dueDay,
        type: dto.type ?? 'EXPENSE',
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, userId: string, dto: UpdateRecurringBillDto) {
    const existing = await this.prisma.recurringBill.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Conta fixa não encontrada');

    if (dto.categoryId) await this.ensureCategoryOwnership(dto.categoryId, userId);
    if (dto.accountId) await this.ensureAccountOwnership(dto.accountId, userId);

    const updated = await this.prisma.recurringBill.update({
      where: { id },
      data: {
        description: dto.description,
        categoryId: dto.categoryId,
        accountId: dto.accountId,
        defaultAmount: dto.defaultAmount,
        dueDay: dto.dueDay,
        type: dto.type,
        isActive: dto.isActive,
      },
    });

    // Lançamentos já gerados (PENDING) pra essa conta fixa ficam "presos" no
    // valor/descrição de quando foram criados — sem isso, corrigir um valor
    // errado aqui (ex: lançou 0,03 por engano) não reflete no que já foi
    // gerado, e o usuário continua vendo o valor errado no Dashboard.
    // Nunca mexe em parcelas já pagas — só nas ainda em aberto.
    await this.prisma.transaction.updateMany({
      where: { recurringBillId: id, status: 'PENDING' },
      data: {
        description: dto.description,
        categoryId: dto.categoryId,
        accountId: dto.accountId,
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.defaultAmount != null ? { amount: dto.defaultAmount } : {}),
      },
    });

    return updated;
  }

  async remove(id: string, userId: string) {
    const existing = await this.prisma.recurringBill.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Conta fixa não encontrada');

    // Exclusão definitiva. Os lançamentos já gerados por essa conta fixa não
    // são apagados — só perdem o vínculo (recurringBillId vira null via
    // onDelete: SetNull), preservando o histórico.
    await this.prisma.recurringBill.delete({ where: { id } });
    return { id };
  }

  /**
   * Gera, de forma idempotente, o lançamento (PENDING) do mês corrente para
   * cada conta fixa (ou receita recorrente) ativa do usuário que ainda não tem lançamento nesse mês.
   * Chamado pelo frontend ao abrir Dashboard/Transações.
   */
  sync(userId: string) {
    // Uma sincronização por usuário de cada vez: Dashboard, Transações e
    // Recorrentes chamam este sync ao abrir, e navegar rápido entre elas
    // deixava duas execuções em paralelo — as duas viam "ainda não gerou
    // este mês" e a conta fixa saía duplicada.
    return this.syncFlight.run(userId, () => this.runSync(userId));
  }

  private async runSync(userId: string) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const month = monthKey(monthStart);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    const bills = await this.prisma.recurringBill.findMany({ where: { userId, isActive: true } });

    if (bills.length === 0) return { generated: 0 };

    // Quase sempre o mês já foi gerado: confere todas as contas de uma vez, em
    // vez de duas idas ao banco por conta.
    const recurringBillId = { in: bills.map((b) => b.id) };
    const [alreadyGenerated, skipped] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          recurringBillId,
          // Pelo mês da conta, não pela data: a do mês passado paga hoje tem data de hoje,
          // e a deste mês ainda precisa ser gerada.
          OR: [{ recurringMonth: month }, { recurringMonth: null, date: { gte: monthStart, lt: monthEnd } }],
        },
        select: { recurringBillId: true },
      }),
      // Mês pulado de propósito (ex: sem futebol em novembro): não recria.
      this.prisma.recurringBillSkip.findMany({ where: { recurringBillId, month }, select: { recurringBillId: true } }),
    ]);
    const done = new Set([...alreadyGenerated, ...skipped].map((r) => r.recurringBillId));

    let generated = 0;
    for (const bill of bills) {
      if (done.has(bill.id)) continue;

      // O banco (Open Finance) pode já ter lançado o pagamento deste mês antes de o pendente existir:
      // vincula em vez de gerar um "em aberto" duplicado.
      const bankPaid = await this.prisma.transaction.findMany({
        where: {
          userId,
          type: bill.type,
          status: 'PAID',
          recurringBillId: null,
          externalId: { not: null },
          date: { gte: new Date(monthStart.getTime() - 3 * 3600 * 1000), lt: monthEnd },
          ...(bill.accountId ? { accountId: bill.accountId } : {}),
        },
        select: { id: true, description: true },
      });
      const adopted = bankPaid
        .map((t) => ({ t, score: nameScore(bill.description, t.description) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)[0];
      if (adopted) {
        await this.prisma.transaction.update({ where: { id: adopted.t.id }, data: { recurringBillId: bill.id, recurringMonth: month } });
        continue;
      }

      let amount: number = bill.defaultAmount != null ? Number(bill.defaultAmount) : 0;
      if (bill.defaultAmount == null) {
        const lastPaid = await this.prisma.transaction.findFirst({
          where: { recurringBillId: bill.id, status: 'PAID' },
          orderBy: { date: 'desc' },
          select: { amount: true },
        });
        amount = lastPaid ? Number(lastPaid.amount) : 0;
      }

      const dueDate = new Date(now.getFullYear(), now.getMonth(), Math.min(bill.dueDay, lastDayOfMonth));

      await this.prisma.transaction.create({
        data: {
          userId,
          accountId: bill.accountId,
          categoryId: bill.categoryId,
          type: bill.type, // EXPENSE (conta a pagar) ou INCOME (receita recorrente a receber)
          description: bill.description,
          amount,
          status: 'PENDING',
          date: dueDate,
          recurringBillId: bill.id,
          recurringMonth: month,
        },
      });
      generated++;
    }

    return { generated };
  }

  private async ensureCategoryOwnership(categoryId: string, userId: string) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!category) throw new ForbiddenException('Categoria não encontrada ou não pertence ao usuário');
  }

  private async ensureAccountOwnership(accountId: string, userId: string) {
    const account = await this.prisma.account.findFirst({ where: { id: accountId, userId } });
    if (!account) throw new ForbiddenException('Conta não encontrada ou não pertence ao usuário');
  }
}
