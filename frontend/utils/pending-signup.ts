const KEY = 'poupay-signup';

/**
 * Prova de que este aparelho fez o cadastro (ou acertou a senha no login). O
 * servidor só confirma o e-mail de uma conta nova junto com ela. Fica na aba:
 * em outro aparelho, basta entrar com a senha para receber outra.
 */
export function savePendingSignup(email: string, signupToken: string | undefined) {
  if (!signupToken) return;
  sessionStorage.setItem(KEY, JSON.stringify({ email: email.trim().toLowerCase(), signupToken }));
}

export function readPendingSignup(email: string): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return saved?.email === email.trim().toLowerCase() ? saved.signupToken : null;
  } catch {
    return null;
  }
}

export function clearPendingSignup() {
  sessionStorage.removeItem(KEY);
}
