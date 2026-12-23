import { parseDay } from '@/utils/date';

/*
 * "Quando as parcelas acabam" (tela Cartões): o que ainda falta de cada compra
 * parcelada, mês a mês, e quando cada uma deixa de pesar.
 */

export interface PendingTx {
  description: string;
  amount: number | string;
  date: string;
  installmentGroupId?: string | null;
  category?: { name: string; color: string } | null;
  installments?: { number: number; totalCount: number; paid: boolean }[];
}

export interface PurchaseAhead {
  id: string;
  name: string;
  color: string | null;
  /** Valor da última parcela: é o que deixa de sair quando acaba. */
  monthly: number;
  remaining: number;
  totalCount: number;
  left: number;
  /** Posição do último mês na linha do tempo (0 = mês atual). */
  endsAt: number;
}

export interface InstallmentsAhead {
  months: { label: string; total: number }[];
  /** Quem acaba antes vem primeiro. */
  purchases: PurchaseAhead[];
  left: number;
  /** O primeiro mês em que as parcelas ficam mais leves, e quanto. */
  relief: { label: string; amount: number; names: string[] };
}

const SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const cents = (n: number) => Math.round(n * 100) / 100;

export function buildInstallmentsAhead(pending: PendingTx[], now: Date): InstallmentsAhead | null {
  const base = now.getFullYear() * 12 + now.getMonth();
  const label = (i: number) => `${SHORT[(base + i) % 12]}/${String(Math.floor((base + i) / 12)).slice(2)}`;
  // parcela atrasada ainda precisa ser paga: pesa no mês atual
  const slot = (date: string) => {
    const d = parseDay(date);
    return Math.max(0, d.getFullYear() * 12 + d.getMonth() - base);
  };

  const groups = new Map<string, PendingTx[]>();
  for (const t of pending) {
    const part = t.installments?.[0];
    if (!t.installmentGroupId || !part || part.paid || part.totalCount < 2) continue;
    groups.set(t.installmentGroupId, [...(groups.get(t.installmentGroupId) ?? []), t]);
  }
  if (groups.size === 0) return null;

  const totals: number[] = [];
  const purchases = [...groups].map(([id, list]): PurchaseAhead => {
    list.sort((a, b) => (a.installments![0].number - b.installments![0].number));
    list.forEach((t) => {
      const i = slot(t.date);
      totals[i] = cents((totals[i] ?? 0) + Number(t.amount));
    });
    const last = list[list.length - 1];
    return {
      id,
      name: last.description.replace(/\s\(\d+\/\d+\)$/, ''),
      color: last.category?.color ?? null,
      monthly: Number(last.amount),
      remaining: list.length,
      totalCount: last.installments![0].totalCount,
      left: cents(list.reduce((s, t) => s + Number(t.amount), 0)),
      endsAt: Math.max(...list.map((t) => slot(t.date))),
    };
  });
  purchases.sort((a, b) => a.endsAt - b.endsAt || b.monthly - a.monthly);

  const first = purchases[0].endsAt;
  const ending = purchases.filter((p) => p.endsAt === first);
  return {
    months: Array.from({ length: totals.length }, (_, i) => ({ label: label(i), total: totals[i] ?? 0 })),
    purchases,
    left: cents(purchases.reduce((s, p) => s + p.left, 0)),
    relief: { label: label(first + 1), amount: cents(ending.reduce((s, p) => s + p.monthly, 0)), names: ending.map((p) => p.name) },
  };
}
