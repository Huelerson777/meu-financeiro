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
