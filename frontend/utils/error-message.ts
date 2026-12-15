import { toast } from 'sonner';

/**
 * Transforma qualquer erro (axios ou não) em uma frase que diz o que houve e o
 * que fazer. `action` completa "Não deu para ___", no infinitivo e com artigo:
 * "salvar o cartão", "excluir a meta".
 *
 * Ordem: sem rede → limite de tentativas → erro do servidor (5xx) → mensagem
 * do backend (já vem em português e específica) → frase padrão.
 */
export function errorMessage(err: unknown, action: string): string {
  const e = err as { response?: { status?: number; data?: { message?: unknown } }; request?: unknown; code?: string };
  const status = e?.response?.status;

  if (!e?.response && (e?.request || e?.code === 'ERR_NETWORK')) {
    return 'Sem conexão com o servidor. Confira sua internet e tente de novo.';
  }
  if (status === 429) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (status && status >= 500) return `Não deu para ${action} agora. O problema foi do nosso lado; tente de novo em instantes.`;

  const raw = e?.response?.data?.message;
  const backend = (Array.isArray(raw) ? raw : [raw]).filter((m): m is string => typeof m === 'string' && m.trim() !== '');
  if (backend.length) {
    // Mensagens padrão do class-validator chegam em inglês ("amount must be a number").
    const english = backend.every((m) => /\b(must|should|is not|are not|cannot|invalid|required)\b/i.test(m) && !/[ãçéêíóõú]/i.test(m));
    if (english) return 'Algum campo ficou inválido. Confira os dados e tente de novo.';
    return backend.join(' · ');
  }

  return `Não deu para ${action}. Tente de novo.`;
}

/** Mostra o erro em toast. Use em `catch` no lugar de montar a mensagem na mão. */
export function notifyError(err: unknown, action: string) {
  toast.error(errorMessage(err, action));
}
