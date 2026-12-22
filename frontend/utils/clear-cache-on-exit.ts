interface Session {
  accessToken: string | null;
  user: { id: string } | null;
}

interface SessionStore {
  subscribe: (listener: (now: Session, before: Session) => void) => () => void;
}

/**
 * Quem sai leva os dados junto: a próxima pessoa a entrar neste navegador não
 * pode ver, nem por um instante, as contas da anterior.
 */
export function clearCacheOnExit(store: SessionStore, cache: { clear: () => void }) {
  return store.subscribe((now, before) => {
    const signedOut = !!before.accessToken && !now.accessToken;
    const switchedUser = !!before.user && before.user.id !== now.user?.id;
    if (signedOut || switchedUser) cache.clear();
  });
}
