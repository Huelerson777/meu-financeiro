import { describe, expect, it } from 'vitest';
import { buildFlight, describeStop } from './year-flight';

const year = (values: Record<number, [number, number]>) =>
  Array.from({ length: 12 }, (_, i) => ({ receitas: values[i]?.[0] ?? 0, despesas: values[i]?.[1] ?? 0 }));

describe('buildFlight', () => {
  it('sem lançamentos no ano, não há voo', () => {
    expect(buildFlight(year({}))).toBeNull();
    expect(buildFlight([])).toBeNull();
  });

  it('vai do primeiro ao último mês com movimento e mantém os vazios do meio', () => {
    const f = buildFlight(year({ 2: [100, 40], 4: [50, 80] }))!;
    expect(f.stops.map((s) => s.name)).toEqual(['Março', 'Abril', 'Maio']);
    expect(f.stops.map((s) => s.left)).toEqual([60, 0, -30]);
    expect(f.stops.map((s) => s.total)).toEqual([60, 60, 30]);
    expect([f.income, f.expense, f.left]).toEqual([150, 120, 30]);
    expect(f.best?.name).toBe('Março');
  });

  it('soma em centavos, sem resto de ponto flutuante', () => {
    expect(buildFlight(year({ 0: [0.1, 0], 1: [0.2, 0] }))!.left).toBe(0.3);
  });

  it('não elege melhor mês com um mês só nem quando nenhum teve sobra', () => {
    expect(buildFlight(year({ 5: [100, 10] }))!.best).toBeNull();
    expect(buildFlight(year({ 5: [10, 100], 6: [0, 5] }))!.best).toBeNull();
  });
});

describe('describeStop', () => {
  const f = buildFlight(year({ 0: [1000, 750], 1: [1000, 200], 2: [100, 300], 4: [80, 80] }))!;
  it('conta o que aconteceu em cada mês', () => {
    expect(f.stops.map((s) => describeStop(s, f.best))).toEqual([
      'Sobraram 25% do que entrou.',
      'Foi o mês em que mais sobrou.',
      'Saiu mais do que entrou, então a estrada desce.',
      'Nenhum lançamento neste mês.',
      'Entrou e saiu o mesmo valor.',
    ]);
  });
});
