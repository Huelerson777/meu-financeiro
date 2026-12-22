import { describe, expect, it } from 'vitest';
import { changePct } from './percent';

describe('changePct', () => {
  it('compara com o período anterior', () => {
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(50, 100)).toBe(-50);
    expect(changePct(-20, 100)).toBe(-120);
  });

  it('não inventa porcentagem sem base que sirva', () => {
    expect(changePct(100, undefined)).toBeNull();
    expect(changePct(100, 0)).toBeNull();
    expect(changePct(109.6, -7)).toBeNull();
    expect(changePct(5000, 1)).toBeNull();
  });
});
