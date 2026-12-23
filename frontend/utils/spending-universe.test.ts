import { describe, expect, it } from 'vitest';
import { buildUniverse, MAX_PLANETS } from './spending-universe';

const cat = (name: string, total: number) => ({ categoryId: `id-${name}`, name, color: '#123456', icon: 'tag', total });

describe('buildUniverse', () => {
  it('sem gasto não há universo', () => {
    expect(buildUniverse(undefined, undefined, new Map())).toBeNull();
    expect(buildUniverse([cat('Lazer', 0)], [], new Map())).toBeNull();
  });

  it('ordena por gasto e compara com o mês anterior e o orçamento', () => {
    const u = buildUniverse([cat('Lazer', 100), cat('Mercado', 400)], [cat('Mercado', 300)], new Map([['id-Mercado', 350]]))!;
    expect(u.total).toBe(500);
    expect(u.planets[0]).toMatchObject({ name: 'Mercado', share: 0.8, delta: 100, budget: 350, size: 1 });
    expect(u.planets[1]).toMatchObject({ name: 'Lazer', delta: null, budget: null, size: 0.5 });
  });

  it('junta as menores em "Outras" sem perder nenhum valor', () => {
    const many = Array.from({ length: 14 }, (_, i) => cat(`C${i}`, 100 - i));
    const u = buildUniverse(many, [], new Map())!;
    expect(u.planets).toHaveLength(MAX_PLANETS);
    expect(u.planets.at(-1)).toMatchObject({ name: 'Outras', categoryId: null });
    expect(u.planets.reduce((s, p) => s + p.total, 0)).toBe(u.total);
    expect(buildUniverse(many.slice(0, MAX_PLANETS), [], new Map())!.planets.at(-1)!.name).not.toBe('Outras');
  });
});
