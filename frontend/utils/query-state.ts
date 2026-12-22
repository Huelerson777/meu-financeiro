/**
 * A busca terminou e não há nada para mostrar. Com dados já carregados, uma
 * atualização que falha não conta: vale o que está na tela.
 */
export function failedToLoad(query: { data: unknown; isLoading: boolean }): boolean {
  return query.data === undefined && !query.isLoading;
}
