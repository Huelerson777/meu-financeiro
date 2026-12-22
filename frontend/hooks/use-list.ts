import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from '@/services/api';
import { listOf } from '@/utils/api-list';
import { notifyError } from '@/utils/error-message';

/**
 * Lista da API guardada entre uma visita e outra da tela: volta na hora com o
 * que já se sabia e confere no servidor por trás.
 */
export function useList<T>(queryKey: QueryKey, url: string, params?: Record<string, string | number>) {
  return useQuery({
    queryKey,
    queryFn: () => api.get(url, { params }).then((r) => listOf<T>(r.data)),
    refetchOnMount: 'always',
  });
}

export const useCategoryList = <T>() => useList<T>(['categories'], '/categories');

/**
 * Depois de salvar ou excluir. Um lançamento mexe em saldo, fatura, metas e
 * Início ao mesmo tempo: o que está na tela busca de novo agora, o resto na
 * próxima visita.
 */
export function useRefreshAll() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries(), [queryClient]);
}

interface Refreshable {
  isRefetchError: boolean;
  errorUpdatedAt: number;
  error: unknown;
}

/** Com a lista na tela, ela fica; só avisa que não deu para atualizar. */
export function useRefreshWarning(query: Refreshable, action: string) {
  // Uma falha de antes de abrir a tela já foi avisada.
  const warnedAt = useRef(query.errorUpdatedAt);
  const { isRefetchError, errorUpdatedAt, error } = query;
  useEffect(() => {
    if (!isRefetchError || errorUpdatedAt <= warnedAt.current) return;
    warnedAt.current = errorUpdatedAt;
    notifyError(error, action);
  }, [isRefetchError, errorUpdatedAt, error, action]);
}

/**
 * Pede ao servidor para gerar o que falta do mês (contas fixas, compras
 * recorrentes) quando a tela abre. A lista não espera por isso: só busca de
 * novo se algo foi gerado.
 */
export function useSyncOnOpen(url: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    api
      .post(url)
      .then(async (res) => {
        if ((res.data?.data ?? res.data)?.generated === 0) return;
        // Uma busca que saiu antes de o servidor gerar pode voltar sem o item
        // novo: espera ela terminar e só então pede de novo.
        await queryClient.refetchQueries({ type: 'active', fetchStatus: 'fetching' }, { cancelRefetch: false });
        await queryClient.invalidateQueries();
      })
      .catch(() => {});
  }, [url, queryClient]);
}
