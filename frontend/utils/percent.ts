/**
 * Variação em % sobre o período anterior. Devolve null quando não há conta
 * honesta a mostrar: sem base, base zerada ou negativa (subir de -R$ 7 para
 * R$ 109 não é "1666%") ou base tão pequena que o número vira ruído.
 */
export function changePct(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return Math.abs(pct) > 999 ? null : pct;
}
