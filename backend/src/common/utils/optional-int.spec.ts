import { optionalInt } from './optional-int';

describe('optionalInt', () => {
  it('ausente ou vazio vira undefined (vale o padrão do service)', () => {
    expect(optionalInt('months', undefined, 1, 60)).toBeUndefined();
    expect(optionalInt('months', '', 1, 60)).toBeUndefined();
  });

  it('aceita os limites', () => {
    expect(optionalInt('months', '1', 1, 60)).toBe(1);
    expect(optionalInt('months', '60', 1, 60)).toBe(60);
  });

  it.each(['1000000000', '61', '0', '-1', '1.5', 'abc', '1e9'])('recusa %s', (value) => {
    expect(() => optionalInt('months', value, 1, 60)).toThrow('months deve ser um número entre 1 e 60');
  });

  it('recusa parâmetro repetido na URL (chega como lista)', () => {
    expect(() => optionalInt('months', ['1', '2'] as any, 1, 60)).toThrow();
  });
});
