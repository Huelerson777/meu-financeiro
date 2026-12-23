/*
 * "O dinheiro se mexeu": quando a API confirma um lançamento, o fundo vivo
 * (components/three/immersive-bg.tsx) reage. Fica no cliente da API para valer
 * em qualquer tela, sem cada formulário ter que lembrar de avisar.
 */
export type MoneyPulse = 'in' | 'out' | 'move';

const EVENT = 'poupay:money';

interface Saved {
  method?: string;
  url?: string;
  /** Corpo enviado (o axios já o transformou em texto). */
  sent?: unknown;
  /** Corpo recebido. */
  received?: unknown;
}

const read = (v: unknown): Record<string, unknown> => {
  if (typeof v === 'string') {
    try {
      return read(JSON.parse(v));
    } catch {
      return {};
    }
  }
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  return o.data && typeof o.data === 'object' ? (o.data as Record<string, unknown>) : o;
};

/** Diz para onde o dinheiro foi, ou null se o pedido não mexe em dinheiro. */
export function moneyPulseOf({ method, url = '', sent, received }: Saved): MoneyPulse | null {
  const verb = method?.toLowerCase();
  const path = url.split('?')[0];
  if (verb !== 'post' && verb !== 'patch') return null;

  if (verb === 'post' && path === '/accounts/transfer') return 'move';
  if (verb === 'post' && /^\/goals\/[^/]+\/contribute$/.test(path)) return 'move';
  if (verb === 'post' && /^\/cards\/[^/]+\/(purchases|invoices\/pay)$/.test(path)) return 'out';
  if (verb === 'patch' && /^\/cards\/installments\/([^/]+\/pay|pay-batch)$/.test(path)) return 'out';

  const created = verb === 'post' && path === '/transactions';
  const paid = verb === 'patch' && /^\/transactions\/[^/]+$/.test(path) && read(sent).status === 'PAID';
  if (!created && !paid) return null;
  const type = read(sent).type ?? read(received).type;
  return type === 'INCOME' ? 'in' : type === 'EXPENSE' ? 'out' : null;
}

export function emitMoneyPulse(pulse: MoneyPulse | null) {
  if (pulse && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT, { detail: pulse }));
}

export function onMoneyPulse(listener: (pulse: MoneyPulse) => void) {
  const handle = (e: Event) => listener((e as CustomEvent<MoneyPulse>).detail);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
