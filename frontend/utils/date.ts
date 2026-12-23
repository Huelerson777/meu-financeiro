/**
 * O dia de uma data no fuso do navegador, em "AAAA-MM-DD" (o formato do
 * <input type="date"> e dos filtros da API).
 *
 * `toISOString()` devolve a data em UTC: no Brasil (UTC-3), depois das 21h
 * isso já é o dia seguinte; em fusos à frente de UTC, a meia-noite local cai
 * no dia anterior.
 */
export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Hoje no fuso do navegador, em "AAAA-MM-DD". */
export function todayLocalISO(now: Date = new Date()): string {
  return toLocalISODate(now);
}

/**
 * O dia de uma data da API, como meia-noite no fuso do navegador.
 *
 * Vencimentos e lançamentos não têm hora: a API os manda como meia-noite UTC.
 * `new Date(iso)` lê isso como 21h do dia anterior no Brasil e a tela mostra
 * um dia a menos. Para momentos de verdade (última sincronização, criação),
 * continue usando `new Date`.
 */
export function parseDay(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(iso);
}

/** "5 de janeiro", "1º de janeiro". */
export function dayMonth(date: Date): string {
  const day = date.getDate() === 1 ? '1º' : date.getDate();
  return `${day} de ${date.toLocaleDateString('pt-BR', { month: 'long' })}`;
}
