import type { CategoryExpense } from '@/services/dashboard.service';
import { buildFlight, type FlightStop } from '@/utils/year-flight';

/*
 * O roteiro da retrospectiva (components/summary/retrospective.tsx): o que
 * dizer do ano, tirado só dos números que o Início já mostra.
 */

export interface RetroCategory {
  key: string;
  name: string;
  color: string;
  total: number;
  /** Parte das saídas com categoria, de 0 a 1. */
  share: number;
}

export interface Retrospective {
  year: number;
  /** O ano ainda não acabou: os textos dizem "até aqui". */
  ongoing: boolean;
  income: number;
  expense: number;
  left: number;
  /** Quanto sobrou de cada 100 reais que entraram. Null sem entradas ou se faltou. */
  savedPct: number | null;
  /** Sobra de cada mês, de janeiro a dezembro. Null nos meses sem lançamento. */
  months: (number | null)[];
  best: FlightStop | null;
  /** Meses com lançamento e, desses, em quantos sobrou. */
  counted: number;
  positive: number;
  /** As maiores, e o resto junto em "Outras". */
  categories: RetroCategory[];
}

/** Em janeiro o ano que interessa ainda é o que acabou. */
export const retrospectiveYear = (now: Date) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());

/** De 15 de dezembro a 31 de janeiro, a retrospectiva aparece também no Início. */
export const isRetrospectiveSeason = (now: Date) => now.getMonth() === 0 || (now.getMonth() === 11 && now.getDate() >= 15);

const cents = (n: number) => Math.round(n * 100) / 100;
const TOP = 5;

export function buildRetrospective(
  year: number,
  flow: { receitas: number; despesas: number }[],
  byMonth: CategoryExpense[][],
  now: Date,
): Retrospective | null {
  const flight = buildFlight(flow);
  if (!flight) return null;

  const moved = flight.stops.filter((s) => s.income > 0 || s.expense > 0);
  const months: (number | null)[] = Array.from({ length: 12 }, () => null);
  moved.forEach((s) => (months[s.month] = s.left));

  const sums = new Map<string, RetroCategory>();
  for (const c of byMonth.flat()) {
    if (!(c.total > 0)) continue;
    const key = c.categoryId ?? c.name;
    const item = sums.get(key) ?? { key, name: c.name, color: c.color, total: 0, share: 0 };
    item.total = cents(item.total + c.total);
    sums.set(key, item);
  }
  const sorted = [...sums.values()].sort((a, b) => b.total - a.total);
  const total = sorted.reduce((s, c) => s + c.total, 0);
  // "Outras" com uma só dentro seria pior do que mostrar o nome dela
  const top = sorted.length > TOP + 1 ? sorted.slice(0, TOP) : sorted;
  const rest = cents(total - top.reduce((s, c) => s + c.total, 0));
  if (rest > 0) top.push({ key: 'outras', name: 'Outras', color: '#8fa39b', total: rest, share: 0 });

  return {
    year,
    ongoing: year === now.getFullYear(),
    income: flight.income,
    expense: flight.expense,
    left: flight.left,
    savedPct: flight.income > 0 && flight.left > 0 ? Math.max(1, Math.floor((flight.left / flight.income) * 100)) : null,
    months,
    best: flight.best,
    counted: moved.length,
    positive: moved.filter((s) => s.left > 0).length,
    categories: top.map((c) => ({ ...c, share: c.total / total })),
  };
}
