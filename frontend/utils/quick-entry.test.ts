import { describe, expect, it } from 'vitest';
import { parseQuickEntry } from './quick-entry';

const today = new Date(2026, 11, 23, 22, 30); // 23/12/2026, tarde da noite
const parse = (s: string) => parseQuickEntry(s, today);

describe('parseQuickEntry', () => {
  it.each([
    ['mercado 45,90', 'Mercado', 45.9],
    ['conta de luz 120', 'Conta de luz', 120],
    ['paguei 50 no mercado', 'Mercado', 50],
    ['gastei R$ 1.250,00 com pneus', 'Pneus', 1250],
    ['aluguel 1.250', 'Aluguel', 1250],
    ['café 12.50', 'Café', 12.5],
    ['2 pizzas 80', '2 pizzas', 80],
    ['farmácia 30 reais', 'Farmácia', 30],
    ['cinema 45,90 2 ingressos', 'Cinema 2 ingressos', 45.9],
    ['notebook 10x 4800', 'Notebook 10x', 4800],
  ])('saída: %s', (text, description, amount) => {
    expect(parse(text)).toEqual({ type: 'EXPENSE', description, amount, date: '2026-12-23' });
  });

  it.each([
    ['recebi 500 de freela', 'Freela', 500],
    ['salário 7800', 'Salário', 7800],
    ['pix da Ana +200', 'Pix da Ana', 200],
  ])('entrada: %s', (text, description, amount) => {
    expect(parse(text)).toMatchObject({ type: 'INCOME', description, amount });
  });

  it.each([
    ['uber 23 ontem', '2026-12-22'],
    ['uber 23 anteontem', '2026-12-21'],
    ['uber 23 dia 12', '2026-12-12'],
    ['uber 23 dia 30', '2026-11-30'],
    ['uber 23 05/10', '2026-10-05'],
    ['uber 23 28/12', '2025-12-28'],
    ['uber 23 05/10/25', '2025-10-05'],
  ])('data: %s', (text, date) => {
    expect(parse(text)).toMatchObject({ description: 'Uber', amount: 23, date });
  });

  it('no começo do ano, "dia 30" é do dezembro anterior', () => {
    expect(parseQuickEntry('uber 23 dia 30', new Date(2027, 0, 5))?.date).toBe('2026-12-30');
  });

  it('data que não existe não vira outro dia', () => {
    expect(parse('uber 23 31/02')?.date).toBe('2026-12-23');
  });

  it.each(['', 'metas', 'mercado', 'mercado 0', 'dia 12', '10x', 'desconto 10%'])('sem valor não é lançamento: "%s"', (text) => {
    expect(parse(text)).toBeNull();
  });
});
