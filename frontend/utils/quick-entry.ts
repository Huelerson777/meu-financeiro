import { toLocalISODate } from './date';

/*
 * Lê um lançamento escrito numa frase curta ("mercado 45,90 ontem"), sem ir ao
 * servidor. É o que a busca rápida (Ctrl+K) usa enquanto a pessoa digita. O
 * resultado só preenche o formulário: quem confere e lança é a pessoa.
 */

export interface QuickEntry {
  type: 'INCOME' | 'EXPENSE';
  description: string;
  amount: number;
  /** "AAAA-MM-DD" */
  date: string;
}

// \b do JavaScript não conhece acento: a borda de palavra é escrita à mão.
const word = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'iu');

const INCOME = word('recebi|ganhei|caiu|entrou|recebimento|sal[áa]rio|reembolso|freela|13º');
const VERBS = word('recebi|ganhei|caiu|entrou|gastei|paguei|comprei|saiu');
const LINK = '(?:no|na|nos|nas|de|do|da|dos|das|com|em|por|para|pra|o|a|um|uma)';
const MONEY = /(r\$\s*)?(?<![\d.,/])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d/]|[.,]\d|\s*x(?!\p{L})|\s*%|\p{L})(?:\s*(?:reais|real)(?!\p{L}))?/giu;

const toNumber = (raw: string) => {
  if (raw.includes(',')) return Number(raw.replace(/\./g, '').replace(',', '.'));
  // "1.250" é mil duzentos e cinquenta; "12.50" veio de um teclado sem vírgula
  return Number(/\.\d{3}$/.test(raw) ? raw.replace(/\./g, '') : raw);
};

function takeDate(text: string, today: Date): { rest: string; date: Date } {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();
  const cut = (match: RegExpExecArray, date: Date) => ({ rest: text.replace(match[0], ' '), date });
  /** Recusa 31/02: o Date viraria 3 de março sem avisar. */
  const real = (year: number, month: number, day: number) => {
    const date = new Date(year, month, day);
    return date.getMonth() === ((month % 12) + 12) % 12 && date.getDate() === day ? date : null;
  };

  const relative = word('hoje|ontem|anteontem').exec(text);
  if (relative) {
    const back = { hoje: 0, ontem: 1, anteontem: 2 }[relative[0].toLowerCase()] ?? 0;
    return cut(relative, new Date(y, m, d - back));
  }
  const full = /(?<![\d/])(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/iu.exec(text);
  if (full) {
    const month = Number(full[2]) - 1;
    const year = full[3] ? Number(full[3].length === 2 ? `20${full[3]}` : full[3]) : y;
    let date = month >= 0 && month < 12 ? real(year, month, Number(full[1])) : null;
    // sem o ano, uma data que ainda não chegou é a do ano passado
    if (date && !full[3] && date > today) date = real(y - 1, month, Number(full[1]));
    if (date) return cut(full, date);
  }
  const day = /(?<![\p{L}\d])dia\s+(\d{1,2})(?![\d/]|[.,]\d)/iu.exec(text);
  if (day) {
    const n = Number(day[1]);
    const date = real(y, n <= d ? m : m - 1, n);
    if (date) return cut(day, date);
  }
  return { rest: text, date: new Date(y, m, d) };
}

/** Devolve null enquanto a frase não tem um valor em dinheiro. */
export function parseQuickEntry(input: string, today: Date = new Date()): QuickEntry | null {
  const text = input.trim();
  if (!text) return null;
  const { rest, date } = takeDate(text, today);

  const found = [...rest.matchAll(MONEY)].map((m) => ({ raw: m[0], sure: !!m[1] || /[.,]/.test(m[2]), amount: toNumber(m[2]) }));
  // "2 pizzas 80": sem R$ nem centavos para decidir, o valor costuma vir por último
  const money = found.find((f) => f.sure && f.amount > 0) ?? found.reverse().find((f) => f.amount > 0);
  if (!money) return null;

  const plus = new RegExp(`\\+\\s*${money.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(rest);
  let description = rest.replace(money.raw, ' ').replace(/(^|\s)[+-](?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  const type = plus || INCOME.test(description) ? 'INCOME' : 'EXPENSE';

  const verbless = description.replace(VERBS, ' ').replace(/\s+/g, ' ').trim();
  if (verbless !== description) description = verbless.replace(new RegExp(`^(?:${LINK}\\s+)+`, 'iu'), '');
  description = description.replace(new RegExp(`(?:\\s+${LINK})+$`, 'iu'), '').replace(new RegExp(`^${LINK}$`, 'iu'), '');
  description = description.charAt(0).toUpperCase() + description.slice(1);

  return { type, description, amount: money.amount, date: toLocalISODate(date) };
}
