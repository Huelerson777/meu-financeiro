'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { clearCacheOnExit } from '@/utils/clear-cache-on-exit';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
            refetchOnWindowFocus: false,
            // O padrão ('online') pausa a busca sem internet: nem erro, nem dados,
            // e a tela mostraria zeros. Assim ela falha, avisa e tenta de novo
            // quando a conexão volta.
            networkMode: 'always',
            refetchOnReconnect: true,
          },
        },
      }),
  );

  useEffect(() => clearCacheOnExit(useAuthStore, client), [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
