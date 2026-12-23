import { describe, expect, it } from 'vitest';
import { affordableAt, applyWhatIf, hasChange, NO_CHANGE } from './what-if';

const balances = [1000, 1500, 2000, 2500];

describe('applyWhatIf', () => {
  it('sem mudança, devolve a projeção como está', () => {
    expect(applyWhatIf(balances, NO_CHANGE)).toEqual(balances);
    expect(hasChange(NO_CHANGE)).toBe(false);
  });
  it('o que muda por mês começa no mês que vem e acumula', () => {
    expect(applyWhatIf(balances, { ...NO_CHANGE, more: 200, less: 100 })).toEqual([1000, 1800, 2600, 3400]);
  });
  it('a compra pesa do mês dela em diante', () => {
    expect(applyWhatIf(balances, { ...NO_CHANGE, purchase: 1200, purchaseAt: 2 })).toEqual([1000, 1500, 800, 1300]);
  });
});

describe('affordableAt', () => {
  it('acha o primeiro mês em que a compra cabe', () => {
    expect(affordableAt(balances, { ...NO_CHANGE, purchase: 1800 })).toBe(2);
    expect(affordableAt(balances, { ...NO_CHANGE, purchase: 900 })).toBe(0);
  });
  it('olha também para os meses seguintes', () => {
    expect(affordableAt([3000, 500, 2500], { ...NO_CHANGE, purchase: 2000 })).toBe(2);
  });
  it('diz quando não cabe', () => {
    expect(affordableAt(balances, { ...NO_CHANGE, purchase: 9000 })).toBe(-1);
  });
});
