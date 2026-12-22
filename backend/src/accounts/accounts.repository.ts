import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

/**
 * Repository Pattern: isola todo acesso a dados (Prisma) do restante da aplicação.
 * O Service nunca fala diretamente com o PrismaClient, apenas com este repositório.
 */
// Colunas aceitas em ?sortBy= — o valor vem da URL, e um nome de campo
// qualquer chegava cru ao Prisma (erro 500 em vez de simplesmente ignorar).
const SORTABLE_FIELDS = new Set(['createdAt', 'updatedAt', 'name', 'type', 'currentBalance']);

@Injectable()
export class AccountsRepository {
  constructor(private prisma: PrismaService) {}

  create(userId: string, dto: CreateAccountDto) {
    return this.prisma.account.create({
      data: {
        userId,
        name: dto.name,
        type: dto.type,
        initialBalance: dto.initialBalance ?? 0,
        currentBalance: dto.initialBalance ?? 0,
        color: dto.color,
        icon: dto.icon,
        includeInDashboard: dto.includeInDashboard ?? true,
      },
    });
  }

  async findManyPaginated(params: {
    userId: string;
    skip: number;
    take: number;
    search?: string;
    sortBy: string;
    sortOrder: 'asc' | 'desc';
  }) {
    const { userId, skip, take, search, sortBy, sortOrder } = params;

    const where: Prisma.AccountWhereInput = {
      userId,
      isArchived: false,
      ...(search && { name: { contains: search, mode: 'insensitive' } }),
    };

    // Fora de transação: só leitura, e a transação custava duas idas a mais ao banco.
    const [items, total] = await Promise.all([
      this.prisma.account.findMany({
        where,
        skip,
        take,
        orderBy: { [SORTABLE_FIELDS.has(sortBy) ? sortBy : 'createdAt']: sortOrder },
      }),
      this.prisma.account.count({ where }),
    ]);

    return { items, total };
  }

  findById(id: string, userId: string) {
    return this.prisma.account.findFirst({ where: { id, userId } });
  }

  update(id: string, dto: UpdateAccountDto) {
    return this.prisma.account.update({ where: { id }, data: dto });
  }

  archive(id: string) {
    return this.prisma.account.update({ where: { id }, data: { isArchived: true } });
  }

  adjustBalance(id: string, amount: Prisma.Decimal | number) {
    return this.prisma.account.update({
      where: { id },
      data: { currentBalance: { increment: amount } },
    });
  }

  // AQUI OCORRE A MÁGICA: Adicionamos o userId para a Transação Visual
  createTransfer(params: {
    userId: string;
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description?: string;
    date?: Date;
  }) {
    const { userId, fromAccountId, toAccountId, amount, description, date } = params;
    const effectiveDate = date ?? new Date();

    // Transação atômica: debita, credita, registra o transfer E a transaction visual numa única operação
    return this.prisma.$transaction(async (tx) => {
      // 1. Debita da conta de origem
      await tx.account.update({
        where: { id: fromAccountId },
        data: { currentBalance: { decrement: amount } },
      });

      // 2. Credita na conta de destino
      await tx.account.update({
        where: { id: toAccountId },
        data: { currentBalance: { increment: amount } },
      });

      // 3. Registra a transferência na tabela interna `transfers`
      const transfer = await tx.transfer.create({
        data: { fromId: fromAccountId, toId: toAccountId, amount, description, date: effectiveDate },
      });

      // 4. Cria a transação visual para a tela e dashboard (vinculada à conta de origem)
      await tx.transaction.create({
        data: {
          userId,
          accountId: fromAccountId,
          type: 'TRANSFER',
          description: description || 'Transferência entre contas',
          amount,
          status: 'PAID',
          date: effectiveDate,
          transferId: transfer.id,
        },
      });

      return transfer;
    });
  }

  findTransferById(id: string) {
    return this.prisma.transfer.findUnique({
      where: { id },
      include: { fromAccount: true, toAccount: true },
    });
  }

  /**
   * Edita uma transferência (ou aporte de investimento) já existente,
   * revertendo o efeito antigo nas duas contas e aplicando o novo —
   * mesmo que a conta de origem/destino tenha mudado.
   */
  updateTransfer(params: {
    id: string;
    oldFromId: string;
    oldToId: string;
    oldAmount: number;
    newFromId: string;
    newToId: string;
    newAmount: number;
    description?: string;
    date?: Date;
  }) {
    const { id, oldFromId, oldToId, oldAmount, newFromId, newToId, newAmount, description, date } = params;

    return this.prisma.$transaction(async (tx) => {
      // 1. Reverte o efeito antigo
      await tx.account.update({ where: { id: oldFromId }, data: { currentBalance: { increment: oldAmount } } });
      await tx.account.update({ where: { id: oldToId }, data: { currentBalance: { decrement: oldAmount } } });

      // 2. Aplica o efeito novo (pode ser em contas diferentes)
      await tx.account.update({ where: { id: newFromId }, data: { currentBalance: { decrement: newAmount } } });
      await tx.account.update({ where: { id: newToId }, data: { currentBalance: { increment: newAmount } } });

      // 3. Atualiza o registro da transferência
      const updatedTransfer = await tx.transfer.update({
        where: { id },
        data: { fromId: newFromId, toId: newToId, amount: newAmount, description, date },
      });

      // 4. Atualiza a transação visual vinculada (se existir)
      await tx.transaction.updateMany({
        where: { transferId: id },
        data: {
          accountId: newFromId,
          amount: newAmount,
          description: description || 'Transferência entre contas',
          date: date ?? undefined,
        },
      });

      return updatedTransfer;
    });
  }

  /**
   * Exclui uma transferência: reverte o saldo nas duas contas e apaga o
   * registro (a transação visual vinculada é apagada em cascata).
   *
   * Se for um aporte que criou um ativo, o ativo sai junto: sozinho ele
   * viraria um ativo "já possuía" (transferId nulo) e, ao ser excluído
   * depois, descontaria o mesmo valor da conta pela segunda vez.
   */
  deleteTransfer(params: { id: string; fromId: string; toId: string; amount: number }) {
    const { id, fromId, toId, amount } = params;

    return this.prisma.$transaction(async (tx) => {
      await tx.investment.deleteMany({ where: { transferId: id } });

      // Apaga antes de mexer no saldo: num toque duplo, a segunda requisição
      // não encontra mais a transferência e não devolve o valor de novo.
      const deleted = await tx.transfer.deleteMany({ where: { id } });
      if (deleted.count === 0) throw new NotFoundException('Transferência não encontrada');

      await tx.account.update({ where: { id: fromId }, data: { currentBalance: { increment: amount } } });
      await tx.account.update({ where: { id: toId }, data: { currentBalance: { decrement: amount } } });
    });
  }

  getTotalBalance(userId: string) {
    return this.prisma.account.aggregate({
      where: { userId, isArchived: false },
      _sum: { currentBalance: true },
    });
  }
}