import type { PaymentsStatusItem } from '@/services/dashboard.service';
import { parseDay, toLocalISODate } from '@/utils/date';

/*
 * O mês dia a dia (tela Calendário): o que já entrou e saiu em cada dia e o
 * que ainda vence.
 */

export interface CalendarTx {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  description: string;
  amount: number | string;
  date: string;
  status?: string;
  accountId?: string | null;
  cardId?: string | null;
  account?: { name: string } | null;
  category?: { name: string; color: string } | null;
  installments?: { paid: boolean; paidAt: string | null }[];
}

export interface CalendarEntry {
  id: string;
  description: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  state: 'done' | 'open' | 'overdue';
  detail: string;
  color: string | null;
}

export interface CalendarDay {
  iso: string;
  day: number;
  isToday: boolean;
  isFuture: boolean;
  spent: number;
  received: number;
  /** Ainda por pagar neste dia. */
  due: number;
  overdue: boolean;
  /** Quanto saiu perto do dia mais caro, de 0 a 1. */
  heat: number;
  entries: CalendarEntry[];
}

export interface MonthCalendar {
  days: CalendarDay[];
  /** Quadrados vazios antes do dia 1 (semana começa no domingo). */
  offset: number;
  topDay: CalendarDay | null;
  /** Dias que já passaram (com hoje) sem nenhuma saída. */
  quietDays: number;
  passedDays: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Parcela de cartão conta no dia em que foi paga, e não no vencimento da fatura. */
const effectiveDay = (t: CalendarTx) => {
  const paidAt = t.cardId ? t.installments?.find((i) => i.paid && i.paidAt)?.paidAt : null;
  return toLocalISODate(parseDay(paidAt ?? t.date));
};

export function buildMonthCalendar(
  month: number,
  year: number,
  transactions: CalendarTx[],
  openItems: PaymentsStatusItem[],
  todayISO: string,
  /** Contas fora do Início também ficam fora daqui, para os números baterem. */
  hiddenAccounts: ReadonlySet<string> = new Set(),
): MonthCalendar {
  const first = new Date(year, month - 1, 1);
  const count = new Date(year, month, 0).getDate();
  const days = Array.from({ length: count }, (_, i): CalendarDay => {
    const iso = toLocalISODate(new Date(year, month - 1, i + 1));
    return { iso, day: i + 1, isToday: iso === todayISO, isFuture: iso > todayISO, spent: 0, received: 0, due: 0, overdue: false, heat: 0, entries: [] };
  });
  const at = new Map(days.map((d) => [d.iso, d]));

  for (const t of transactions) {
    if (t.type === 'TRANSFER' || (!t.cardId && t.accountId && hiddenAccounts.has(t.accountId))) continue;
    const day = at.get(effectiveDay(t));
    if (!day) continue;
    const amount = Number(t.amount) || 0;
    if (t.type === 'INCOME') day.received = cents(day.received + amount);
    else day.spent = cents(day.spent + amount);
    day.entries.push({
      id: t.id, description: t.description, amount, type: t.type, state: 'done',
      detail: [t.category?.name, t.account?.name].filter(Boolean).join(' · '), color: t.category?.color ?? null,
    });
  }

  for (const item of openItems) {
    const day = at.get(toLocalISODate(parseDay(item.dueDate)));
    if (!day) continue;
    if (item.type === 'EXPENSE') {
      day.due = cents(day.due + item.amount);
      day.overdue ||= item.isOverdue;
    }
    day.entries.push({
      id: item.id, description: item.description, amount: item.amount, type: item.type, state: item.isOverdue ? 'overdue' : 'open',
      detail: item.source === '—' ? '' : item.source, color: item.category?.color ?? null,
    });
  }

  const max = Math.max(0, ...days.map((d) => d.spent));
  days.forEach((d) => {
    // raiz: um aluguel não pode apagar todos os outros dias
    d.heat = max > 0 && d.spent > 0 ? Math.sqrt(d.spent / max) : 0;
    d.entries.sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done') || b.amount - a.amount);
  });
  const passed = days.filter((d) => !d.isFuture);
  return {
    days,
    offset: first.getDay(),
    topDay: max > 0 ? days.reduce((a, b) => (b.spent > a.spent ? b : a)) : null,
    quietDays: passed.filter((d) => d.spent <= 0).length,
    passedDays: passed.length,
  };
}
