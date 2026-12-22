import { execSync } from 'node:child_process';
import path from 'node:path';

/** Usuário descartável dos testes. Recriado a cada execução e apagado no fim. */
export const E2E_USER = {
  name: 'Teste E2E',
  email: process.env.E2E_EMAIL ?? 'e2e@poupay.test',
  password: 'E2e#Poupay2026',
};

export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001/api';
const BACKEND_DIR = path.resolve(__dirname, '../../../backend');

type Json = Record<string, any>;

async function request(method: string, url: string, body?: unknown, token?: string) {
  const res = await fetch(`${API_URL}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  return { status: res.status, ok: res.ok, data: (json.data ?? json) as Json };
}

export async function call(method: string, url: string, body: unknown, token: string) {
  const r = await request(method, url, body, token);
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status}: ${JSON.stringify(r.data).slice(0, 300)}`);
  return r.data;
}

export async function login(): Promise<string | null> {
  const r = await request('POST', '/auth/login', { email: E2E_USER.email, password: E2E_USER.password });
  return r.ok ? (r.data.accessToken as string) : null;
}

/** Apaga o usuário de teste, se existir (idempotente). */
export async function deleteUser() {
  const token = await login();
  if (!token) return;
  await call('DELETE', '/users/me', { password: E2E_USER.password }, token);
}

/**
 * Confirma o e-mail direto no banco: o código de verificação só existe no
 * e-mail (ou no log do backend), e o teste não tem caixa de entrada.
 * Usa o DATABASE_URL do backend (.env local ou variável no CI).
 */
function markEmailVerified() {
  const sql = `UPDATE users SET email_verified_at = NOW() WHERE email = '${E2E_USER.email.replace(/'/g, "''")}';`;
  execSync('npx prisma db execute --stdin --schema prisma/schema.prisma', {
    cwd: BACKEND_DIR,
    input: sql,
    stdio: ['pipe', 'ignore', 'inherit'],
  });
}

/** Data no mês corrente, sem passar de hoje (evita lançamentos "previstos"). */
function thisMonth(day: number) {
  const now = new Date();
  const d = Math.min(day, now.getDate());
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function monthsAgo(n: number) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - n, 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`;
}

/** Cria o usuário e um conjunto pequeno de dados conhecidos pelos testes. */
export async function createUserWithData() {
  const reg = await request('POST', '/auth/register', {
    name: E2E_USER.name,
    email: E2E_USER.email,
    password: E2E_USER.password,
  });
  if (!reg.ok) throw new Error(`register → ${reg.status}: ${JSON.stringify(reg.data)}`);
  markEmailVerified();

  const token = await login();
  if (!token) throw new Error('login do usuário de teste falhou depois da verificação');

  const cats = await call('GET', '/categories', undefined, token);
  const list: Json[] = Array.isArray(cats) ? cats : cats.items ?? [];
  const cat = (part: string) => list.find((c) => String(c.name).toLowerCase().includes(part))?.id;

  const nubank = await call('POST', '/accounts', { name: 'Nubank', type: 'CHECKING', initialBalance: 4200, color: '#8B5CF6' }, token);
  await call('POST', '/accounts', { name: 'Reserva', type: 'SAVINGS', initialBalance: 12000, color: '#10B981' }, token);

  const txs: [string, string, number, string, string | undefined][] = [
    ['INCOME', 'Salário', 7800, thisMonth(5), cat('salár')],
    ['EXPENSE', 'Mercado', 486.3, thisMonth(8), cat('aliment')],
    ['EXPENSE', 'Farmácia', 74.5, thisMonth(10), cat('saúde')],
  ];
  for (const [type, description, amount, date, categoryId] of txs) {
    await call('POST', '/transactions', { accountId: nubank.id, type, description, amount, date, categoryId }, token);
  }

  const card = await call(
    'POST',
    '/cards',
    { name: 'Roxinho', limitAmount: 8000, closingDay: 3, dueDay: 10, color: '#8B5CF6', paymentAccountId: nubank.id },
    token,
  );
  await call('POST', `/cards/${card.id}/purchases`, { description: 'Notebook', totalAmount: 4800, installmentsCount: 10, purchaseDate: monthsAgo(2) }, token);

  await call('POST', '/goals', { name: 'Viagem', targetAmount: 9000, currentAmount: 3150 }, token);
}
