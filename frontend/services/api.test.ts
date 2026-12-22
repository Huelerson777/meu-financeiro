import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth-store';
import { api } from './api';

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown = {}) => {
  const response = { status, statusText: '', data, headers: {}, config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(new AxiosError(`HTTP ${status}`, undefined, config, {}, response));
};

/** API falsa: só aceita o token "novo". */
const apiAdapter: AxiosAdapter = (config) =>
  respond(config, config.headers.Authorization === 'Bearer novo' ? 200 : 401, { ok: true });

const logout = vi.fn();
const refresh = vi.fn<Parameters<AxiosAdapter>, ReturnType<AxiosAdapter>>();

beforeEach(() => {
  logout.mockReset();
  refresh.mockReset();
  api.defaults.adapter = apiAdapter;
  axios.defaults.adapter = refresh;
  useAuthStore.setState({ accessToken: 'velho', refreshToken: 'r1', logout });
});

describe('renovação da sessão', () => {
  it('vários pedidos com o token vencido esperam a mesma renovação e todos dão certo', async () => {
    refresh.mockImplementation(async (config) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return respond(config, 200, { data: { accessToken: 'novo', refreshToken: 'r2' } });
    });

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it('sem internet na renovação, continua logado e o erro é de conexão', async () => {
    refresh.mockImplementation((config) => Promise.reject(new AxiosError('offline', 'ERR_NETWORK', config, {})));
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'ERR_NETWORK' });
    expect(logout).not.toHaveBeenCalled();

    // Quando a internet volta, a próxima tentativa renova normalmente.
    refresh.mockImplementation((config) => respond(config, 200, { data: { accessToken: 'novo', refreshToken: 'r2' } }));
    await expect(api.get('/a')).resolves.toMatchObject({ status: 200 });
  });

  it('servidor fora do ar também não encerra a sessão', async () => {
    refresh.mockImplementation((config) => respond(config, 503));
    await expect(api.get('/a')).rejects.toMatchObject({ response: { status: 503 } });
    expect(logout).not.toHaveBeenCalled();
  });

  it('sai quando o servidor recusa a renovação', async () => {
    refresh.mockImplementation((config) => respond(config, 401));
    await expect(api.get('/a')).rejects.toMatchObject({ response: { status: 401 } });
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
