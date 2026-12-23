/*
 * O ciclo da fatura (tela Cartões): em que dia uma compra de hoje é paga,
 * quando a fatura vira e qual cartão dá mais prazo.
 */

/**
 * Vencimento de uma compra. A mesma regra do servidor
 * (`calculateInstallmentDueDate` em cards.service.ts): no dia do fechamento a
 * compra já cai na fatura seguinte.
 */
export function dueOfPurchase(purchase: Date, closingDay: number, dueDay: number): Date {
  let month = purchase.getMonth();
  if (purchase.getDate() >= closingDay) month += 1;
  if (dueDay < closingDay) month += 1;
  const lastDay = new Date(purchase.getFullYear(), month + 1, 0).getDate();
  return new Date(purchase.getFullYear(), month, Math.min(dueDay, lastDay));
}

const DAY = 86_400_000;
const midday = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
export const daysBetween = (from: Date, to: Date) => Math.round((midday(to).getTime() - midday(from).getTime()) / DAY);

export interface CardCycle {
  /** Quando se paga uma compra feita hoje. */
  due: Date;
  daysToPay: number;
  /** Primeiro dia em que uma compra já cai na fatura seguinte. */
  turns: Date;
  turnsIn: number;
  /** Quando se paga uma compra feita nesse dia. */
  dueAfter: Date;
}

export function cardCycle(closingDay: number, dueDay: number, today: Date): CardCycle {
  const due = dueOfPurchase(today, closingDay, dueDay);
  let turnsIn = 1;
  let turns = today;
  let dueAfter = due;
  // dia a dia, em vez de conta de meses: fevereiro e "fecha dia 31" saem certos sozinhos
  for (; turnsIn <= 62; turnsIn++) {
    turns = new Date(today.getFullYear(), today.getMonth(), today.getDate() + turnsIn);
    dueAfter = dueOfPurchase(turns, closingDay, dueDay);
    if (dueAfter.getTime() !== due.getTime()) break;
  }
  return { due, daysToPay: daysBetween(today, due), turns, turnsIn, dueAfter };
}

export interface CycleCard {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  /** Limite que ainda sobra. */
  available: number;
}

/** O cartão que dá mais prazo hoje. Sem limite não conta; empate não tem vencedor. */
export function bestCardToday<T extends CycleCard>(cards: T[], today: Date): { card: T; daysToPay: number } | null {
  const ranked = cards
    .filter((c) => c.available > 0)
    .map((card) => ({ card, daysToPay: cardCycle(card.closingDay, card.dueDay, today).daysToPay }))
    .sort((a, b) => b.daysToPay - a.daysToPay);
  if (ranked.length < 2 || ranked[0].daysToPay === ranked[1].daysToPay) return null;
  return ranked[0];
}
