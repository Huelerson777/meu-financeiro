import type { CategoryExpense } from '@/services/dashboard.service';

/*
 * O mapa do "Universo de gastos" (components/dashboard/spending-universe.tsx):
 * cada categoria do mês vira um planeta. Quanto maior o gasto, maior o planeta
 * e mais perto do centro ele gira.
 */

export interface Planet {
  key: string;
  /** null no planeta "Outras", que junta as menores. */
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
  /** Parte do gasto do mês, de 0 a 1. */
  share: number;
  /** Diferença em R$ para o mês anterior. null quando não havia gasto para comparar. */
  delta: number | null;
  /** Orçamento da categoria no mês, se houver. */
  budget: number | null;
  /** Tamanho relativo ao maior planeta, de 0 a 1 (a área acompanha o valor). */
  size: number;
}

export interface Universe {
  planets: Planet[];
  total: number;
}

export const MAX_PLANETS = 9;
const cents = (n: number) => Math.round(n * 100) / 100;

export function buildUniverse(
  data: CategoryExpense[] | undefined,
  previous: CategoryExpense[] | undefined,
  budgets: Map<string, number>,
): Universe | null {
  const key = (c: CategoryExpense) => c.categoryId ?? c.name;
  const sorted = (data ?? []).filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  if (sorted.length === 0) return null;
  const total = cents(sorted.reduce((s, c) => s + c.total, 0));
  const before = new Map((previous ?? []).map((c) => [key(c), c.total]));

  // Um planeta a mais no limite é melhor que "Outras" com uma categoria só.
  const cut = sorted.length > MAX_PLANETS ? MAX_PLANETS - 1 : sorted.length;
  const planets = sorted.slice(0, cut).map((c): Omit<Planet, 'size'> => {
    const prev = before.get(key(c));
    return {
      key: key(c),
      categoryId: c.categoryId,
      name: c.name,
      color: c.color,
      total: c.total,
      share: c.total / total,
      delta: prev ? cents(c.total - prev) : null,
      budget: (c.categoryId && budgets.get(c.categoryId)) || null,
    };
  });
  const rest = sorted.slice(cut);
  if (rest.length > 0) {
    const sum = cents(rest.reduce((s, c) => s + c.total, 0));
    planets.push({ key: 'outras', categoryId: null, name: 'Outras', color: '#8aa39a', total: sum, share: sum / total, delta: null, budget: null });
  }
  const max = Math.max(...planets.map((p) => p.total));
  return { total, planets: planets.map((p) => ({ ...p, size: Math.sqrt(p.total / max) })) };
}
