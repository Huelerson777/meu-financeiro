import { describe, expect, it } from 'vitest';
import { buildRetrospective, isRetrospectiveSeason, retrospectiveYear } from './retrospective';

const flow = (pairs: [number, number][]) => Array.from({ length: 12 }, (_, i) => ({ receitas: pairs[i]?.[0] ?? 0, despesas: pairs[i]?.[1] ?? 0 }));
const cat = (name: string, total: number) => ({ categoryId: name, name, color: '#123456', icon: 'tag', total });
const now = new Date(2026, 11, 23);

describe('buildRetrospective', () => {
  it('não existe sem lançamentos', () => {
    expect(buildRetrospective(2026, flow([]), [], now)).toBeNull();
  });

  it('soma o ano, acha o melhor mês e conta os meses em que sobrou', () => {
    const r = buildRetrospective(2026, flow([[1000, 800], [1000, 1200], [0, 0], [2000, 1000]]), [], now)!;
    expect(r).toMatchObject({ income: 4000, expense: 3000, left: 1000, savedPct: 25, counted: 3, positive: 2, ongoing: true });
    expect(r.best?.name).toBe('Abril');
    expect(r.months.slice(0, 5)).toEqual([200, -200, null, 1000, null]);
  });

  it('não inventa porcentagem guardada quando faltou ou não entrou nada', () => {
    expect(buildRetrospective(2025, flow([[100, 300]]), [], now)).toMatchObject({ savedPct: null, left: -200, ongoing: false });
    expect(buildRetrospective(2026, flow([[0, 300]]), [], now)!.savedPct).toBeNull();
  });

  it('junta a mesma categoria de meses diferentes', () => {
    const r = buildRetrospective(2026, flow([[1, 1]]), [[cat('Mercado', 10.1), cat('Lazer', 5)], [cat('Mercado', 20.2)]], now)!;
    expect(r.categories.map((c) => [c.name, c.total])).toEqual([['Mercado', 30.3], ['Lazer', 5]]);
    expect(r.categories.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
  });

  it('agrupa as pequenas em "Outras" só quando são duas ou mais', () => {
    const list = (n: number) => [Array.from({ length: n }, (_, i) => cat(`c${i}`, 100 - i))];
    expect(buildRetrospective(2026, flow([[1, 1]]), list(6), now)!.categories.map((c) => c.name)).not.toContain('Outras');
    const many = buildRetrospective(2026, flow([[1, 1]]), list(8), now)!.categories;
    expect(many).toHaveLength(6);
    expect(many[5]).toMatchObject({ name: 'Outras', total: 95 + 94 + 93 });
  });
});

describe('temporada', () => {
  it('em janeiro fala do ano que acabou', () => {
    expect(retrospectiveYear(new Date(2027, 0, 10))).toBe(2026);
    expect(retrospectiveYear(new Date(2027, 1, 1))).toBe(2027);
  });
  it('vai de 15 de dezembro a 31 de janeiro', () => {
    expect([[11, 14], [11, 15], [0, 31], [1, 1]].map(([m, d]) => isRetrospectiveSeason(new Date(2026, m, d)))).toEqual([false, true, true, false]);
  });
});
