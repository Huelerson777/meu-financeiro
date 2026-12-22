import { describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import { clearCacheOnExit } from './clear-cache-on-exit';

type Session = { accessToken: string | null; user: { id: string } | null };

function setup(initial: Session) {
  const store = create<Session>(() => initial);
  const cache = { clear: vi.fn() };
  clearCacheOnExit(store, cache);
  return { store, cache };
}

describe('clearCacheOnExit', () => {
  it('sair da conta limpa o que estava guardado', () => {
    const { store, cache } = setup({ accessToken: 'a', user: { id: 'ana' } });
    store.setState({ accessToken: null, user: null });
    expect(cache.clear).toHaveBeenCalledTimes(1);
  });

  it('entrar com outra conta sem ter saído também limpa', () => {
    const { store, cache } = setup({ accessToken: 'a', user: { id: 'ana' } });
    store.setState({ user: { id: 'bia' } });
    expect(cache.clear).toHaveBeenCalledTimes(1);
  });

  it('renovar o token ou editar o perfil não limpa', () => {
    const { store, cache } = setup({ accessToken: 'a', user: { id: 'ana' } });
    store.setState({ accessToken: 'b' });
    store.setState({ user: { id: 'ana' } });
    expect(cache.clear).not.toHaveBeenCalled();
  });
});
