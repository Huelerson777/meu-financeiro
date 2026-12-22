import { describe, expect, it } from 'vitest';
import { parseDay, todayLocalISO, toLocalISODate } from './date';

// O vitest.config.ts fixa o fuso em America/Sao_Paulo, então estes testes pegam
// a volta do toISOString() também no CI, que roda em UTC.
describe('toLocalISODate', () => {
  it('às 22h em Brasília ainda é hoje, não amanhã', () => {
    const lateNight = new Date('2026-12-01T01:00:00.000Z'); // 30/11, 22h
    expect(toLocalISODate(lateNight)).toBe('2026-11-30');
  });

  it('devolve o primeiro e o último dia do mês', () => {
    expect(toLocalISODate(new Date(2026, 1, 1))).toBe('2026-02-01');
    expect(toLocalISODate(new Date(2026, 2, 0))).toBe('2026-02-28');
  });
});

describe('todayLocalISO', () => {
  it('usa o dia do fuso local, não o de UTC', () => {
    // 23h30 no horário local: em UTC-3 o toISOString() já mostraria o dia seguinte.
    const lateNight = new Date(2026, 10, 11, 23, 30);
    expect(todayLocalISO(lateNight)).toBe('2026-11-11');
  });

  it('completa mês e dia com zero', () => {
    expect(todayLocalISO(new Date(2026, 0, 5, 8, 0))).toBe('2026-01-05');
  });
});

describe('parseDay', () => {
  it('o vencimento dia 1º continua dia 1º no Brasil', () => {
    expect(toLocalISODate(parseDay('2026-12-01T00:00:00.000Z'))).toBe('2026-12-01');
  });

  it('serve para as datas gravadas ao meio-dia e para a data pura', () => {
    expect(toLocalISODate(parseDay('2026-12-01T12:00:00.000Z'))).toBe('2026-12-01');
    expect(toLocalISODate(parseDay('2026-12-01'))).toBe('2026-12-01');
  });
});
