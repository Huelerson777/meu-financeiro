import { describe, expect, it } from 'vitest';
import { bestCardToday, cardCycle, dueOfPurchase } from './card-cycle';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

describe('dueOfPurchase', () => {
  it('antes do fechamento cai na fatura deste ciclo', () => {
    expect(dueOfPurchase(d(2026, 12, 2), 3, 10)).toEqual(d(2026, 12, 10));
  });
  it('no dia do fechamento já cai na seguinte, virando o ano', () => {
    expect(dueOfPurchase(d(2026, 12, 3), 3, 10)).toEqual(d(2027, 1, 10));
  });
  it('vencimento antes do fechamento fica no outro mês', () => {
    expect(dueOfPurchase(d(2026, 12, 23), 25, 5)).toEqual(d(2027, 1, 5));
  });
  it('dia 31 não transborda em fevereiro', () => {
    expect(dueOfPurchase(d(2027, 2, 1), 20, 31)).toEqual(d(2027, 2, 28));
  });
});

describe('cardCycle', () => {
  it('conta os dias até pagar e até a fatura virar', () => {
    expect(cardCycle(3, 10, d(2026, 12, 23))).toEqual({ due: d(2027, 1, 10), daysToPay: 18, turns: d(2027, 1, 3), turnsIn: 11, dueAfter: d(2027, 2, 10) });
  });
  it('fechamento 31 num mês de 30 dias vira no dia 1', () => {
    expect(cardCycle(31, 10, d(2026, 11, 20)).turns).toEqual(d(2026, 12, 1));
  });
});

describe('bestCardToday', () => {
  const card = (id: string, closingDay: number, dueDay: number, available = 100) => ({ id, name: id, closingDay, dueDay, available });
  const today = d(2026, 12, 23);
  it('escolhe o de maior prazo', () => {
    expect(bestCardToday([card('a', 3, 10), card('b', 20, 28)], today)).toMatchObject({ card: { id: 'b' }, daysToPay: 36 });
  });
  it('ignora cartão sem limite, e não elege ninguém com um só ou empatado', () => {
    expect(bestCardToday([card('a', 3, 10), card('b', 20, 28, 0)], today)).toBeNull();
    expect(bestCardToday([card('a', 3, 10), card('b', 3, 10)], today)).toBeNull();
  });
});
