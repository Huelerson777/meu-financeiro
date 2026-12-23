import axios from 'axios';
import { useAuthStore } from '@/stores/auth-store';
import { emitMoneyPulse, moneyPulseOf } from '@/utils/money-pulse';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

// Base relativa (/api-proxy) = API sob a mesma origem do site: o refresh
// token trafega só no cookie httpOnly (first-party) e nunca chega ao JS.
// Com URL absoluta mantém o contrato antigo (refreshToken no corpo).
export const USES_COOKIE_TRANSPORT = API_BASE_URL.startsWith('/');
export const TRANSPORT_HEADERS: Record<string, string> = USES_COOKIE_TRANSPORT
  ? { 'X-Token-Transport': 'cookie' }
  : {};

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: TRANSPORT_HEADERS,
  withCredentials: USES_COOKIE_TRANSPORT,
});

api.interceptors.request.use((config) => {
  // Tenta pegar o token do Zustand primeiro, se não tiver pega do LocalStorage
  let token = useAuthStore.getState().accessToken;

  if (!token && typeof window !== 'undefined') {
    token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  }

  if (token) {
    const cleanToken = token.replace(/^Bearer\s+/i, '');
    config.headers.Authorization = `Bearer ${cleanToken}`;
  }
  return config;
});

const bearer = (token: string | null | undefined) => `Bearer ${(token ?? '').replace(/^Bearer\s+/i, '')}`;

/** Troca o refresh token por um access token novo. Devolve null se não há sessão para renovar. */
async function requestNewToken(): Promise<string | null> {
  // Cookie mode: o navegador manda o cookie sozinho. O token do
  // localStorage só existe pra sessões antigas (migração) — vai no corpo
  // uma única vez, o backend troca por cookie e o legado é apagado.
  const legacy = useAuthStore.getState().refreshToken;
  const refreshToken =
    legacy ?? (USES_COOKIE_TRANSPORT || typeof window === 'undefined' ? null : localStorage.getItem('refreshToken'));
  if (!USES_COOKIE_TRANSPORT && !refreshToken) return null;

  const { data } = await axios.post(
    `${API_BASE_URL}/auth/refresh`,
    refreshToken ? { refreshToken } : {},
    { headers: TRANSPORT_HEADERS, withCredentials: USES_COOKIE_TRANSPORT },
  );
  const accessToken = data?.data?.accessToken || data?.accessToken;
  if (!accessToken) return null;

  const { rememberMe } = useAuthStore.getState();
  useAuthStore.getState().setTokens(accessToken, data?.data?.refreshToken || data?.refreshToken || null, rememberMe);
  return accessToken;
}

/**
 * O servidor aceita cada refresh token uma vez só. Com duas abas renovando
 * juntas, a segunda usaria um token já trocado e a pessoa seria deslogada nas
 * duas. O lock põe as abas em fila; quem chega depois lê o token novo que a
 * outra aba já guardou.
 */
async function renewAcrossTabs(expired: string | null): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.locks) return requestNewToken();
  return navigator.locks.request('poupay-refresh', async () => {
    await useAuthStore.persist?.rehydrate();
    const current = useAuthStore.getState().accessToken;
    return current && current !== expired ? current : requestNewToken();
  });
}

let renewing: Promise<string | null> | null = null;

/** Uma renovação por vez: quem receber 401 enquanto isso espera a mesma resposta. */
function renewSession(expired: string | null) {
  renewing ??= renewAcrossTabs(expired).finally(() => {
    renewing = null;
  });
  return renewing;
}

api.interceptors.response.use(
  (response) => {
    const { method, url, data } = response.config;
    emitMoneyPulse(moneyPulseOf({ method, url, sent: data, received: response.data }));
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) return Promise.reject(error);
    originalRequest._retry = true;

    const current = useAuthStore.getState().accessToken;
    let token: string | null;
    if (current && originalRequest.headers.Authorization !== bearer(current)) {
      // A sessão foi renovada enquanto este pedido estava no ar.
      token = current;
    } else {
      try {
        token = await renewSession(current);
      } catch (refreshError) {
        const status = (refreshError as { response?: { status?: number } }).response?.status;
        // Só o servidor encerra a sessão. Sem internet, com o servidor fora do
        // ar ou no limite de tentativas, a pessoa continua dentro e tenta de novo.
        if (status !== 401 && status !== 403) return Promise.reject(refreshError);
        useAuthStore.getState().logout();
        return Promise.reject(error);
      }
    }
    if (!token) return Promise.reject(error);

    originalRequest.headers.Authorization = bearer(token);
    return api(originalRequest);
  },
);

export default api;
