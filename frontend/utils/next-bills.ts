import { daysBetween } from './card-cycle';
import { parseDay } from './date';

/* Contas fixas na ordem em que vencem (tela Recorrentes). */

export interface FixedBill {
  id: string;
  description: string;
  defaultAmount: number | string | null;
  dueDay: number;
  category?: { name: string; color: string } | null;
}

/** O lançamento que a conta fixa gerou neste mês. */
export interface BillEntry {
  recurringBillId?: string | null;
  status: string;
  date: string;
}

export interface UpcomingBill {
  id: string;
  name: string;
  /** null = valor variável. */
  amount: number | null;
  date: Date;
  /** Negativo = venceu e continua em aberto. */
  inDays: number;
  color: string | null;
}

export function nextBills(bills: FixedBill[], today: Date, entries: BillEntry[] = []): UpcomingBill[] {
  const on = (monthsAhead: number, day: number) => {
    const last = new Date(today.getFullYear(), today.getMonth() + monthsAhead + 1, 0).getDate();
    return new Date(today.getFullYear(), today.getMonth() + monthsAhead, Math.min(day, last));
  };
  return bills
    .map((b) => {
      const mine = entries.filter((e) => e.recurringBillId === b.id);
      const open = mine.find((e) => e.status === 'PENDING');
      let date = on(0, b.dueDay);
      // em aberto: vale a data do lançamento, mesmo vencida. Paga: só no mês que vem.
      if (open) date = parseDay(open.date);
      else if (mine.some((e) => e.status === 'PAID') || daysBetween(today, date) < 0) date = on(1, b.dueDay);
      return {
        id: b.id,
        name: b.description,
        amount: b.defaultAmount == null ? null : Number(b.defaultAmount),
        date,
        inDays: daysBetween(today, date),
        color: b.category?.color ?? null,
      };
    })
    .sort((a, b) => a.inDays - b.inDays || (b.amount ?? 0) - (a.amount ?? 0));
}
