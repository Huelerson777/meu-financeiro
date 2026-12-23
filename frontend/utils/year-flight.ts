/*
 * O roteiro do "Voo pelo ano" (components/dashboard/year-flight.tsx): de qual
 * mês a qual mês voar, quanto sobrou em cada um e quanto já tinha acumulado.
 */

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const;

export interface FlightStop {
  /** 0 = janeiro. */
  month: number;
  name: string;
  income: number;
  expense: number;
  /** Sobra do mês: entradas − saídas. */
  left: number;
  /** Soma das sobras desde o começo do ano. É a altura do voo. */
  total: number;
}

export interface Flight {
  stops: FlightStop[];
  income: number;
  expense: number;
  left: number;
  /** Mês com a maior sobra. Só existe com dois meses ou mais e sobra positiva. */
  best: FlightStop | null;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** `months` começa em janeiro. Devolve null quando o ano não tem nenhum lançamento. */
export function buildFlight(months: { receitas: number; despesas: number }[]): Flight | null {
  const moved = months.map((m) => Number(m.receitas) > 0 || Number(m.despesas) > 0);
  const first = moved.indexOf(true);
  if (first < 0) return null;
  const last = moved.lastIndexOf(true);

  let total = 0;
  const stops = months.slice(first, last + 1).map((m, i): FlightStop => {
    const income = Number(m.receitas) || 0;
    const expense = Number(m.despesas) || 0;
    const left = cents(income - expense);
    total = cents(total + left);
    return { month: first + i, name: MONTH_NAMES[first + i], income, expense, left, total };
  });

  const top = stops.reduce((a, b) => (b.left > a.left ? b : a));
  return {
    stops,
    income: cents(stops.reduce((s, m) => s + m.income, 0)),
    expense: cents(stops.reduce((s, m) => s + m.expense, 0)),
    left: total,
    best: stops.length > 1 && top.left > 0 ? top : null,
  };
}

/** Uma frase sobre o mês, no tom do app. */
export function describeStop(stop: FlightStop, best: FlightStop | null): string {
  if (stop.income === 0 && stop.expense === 0) return 'Nenhum lançamento neste mês.';
  if (stop.left < 0) return 'Saiu mais do que entrou, então a estrada desce.';
  if (stop.left === 0) return 'Entrou e saiu o mesmo valor.';
  if (best && stop.month === best.month) return 'Foi o mês em que mais sobrou.';
  return `Sobraram ${Math.max(1, Math.floor((stop.left / stop.income) * 100))}% do que entrou.`;
}
