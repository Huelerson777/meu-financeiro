import { describe, expect, it } from 'vitest';
import { errorMessage } from './error-message';

describe('errorMessage', () => {
  it('sem resposta do servidor vira aviso de conexão', () => {
    expect(errorMessage({ request: {}, code: 'ERR_NETWORK' }, 'salvar o cartão')).toBe(
      'Sem conexão com o servidor. Confira sua internet e tente de novo.',
    );
  });

  it('5xx não vaza "Request failed with status code"', () => {
    const msg = errorMessage({ response: { status: 500, data: {} }, message: 'Request failed with status code 500' }, 'salvar o cartão');
    expect(msg).toBe('Não deu para salvar o cartão agora. O problema foi do nosso lado; tente de novo em instantes.');
  });

  it('429 pede para esperar', () => {
    expect(errorMessage({ response: { status: 429 } }, 'entrar')).toMatch(/Espere um minuto/);
  });

  it('usa a mensagem em português do backend', () => {
    const err = { response: { status: 400, data: { message: 'Essa compra é de cartão: exclua pela fatura.' } } };
    expect(errorMessage(err, 'excluir o lançamento')).toBe('Essa compra é de cartão: exclua pela fatura.');
  });

  it('junta listas de mensagens do backend', () => {
    const err = { response: { status: 400, data: { message: ['Informe o nome.', 'Informe o valor.'] } } };
    expect(errorMessage(err, 'salvar')).toBe('Informe o nome. · Informe o valor.');
  });

  it('troca mensagens padrão em inglês do validador', () => {
    const err = { response: { status: 400, data: { message: ['amount must be a number conforming to the specified constraints'] } } };
    expect(errorMessage(err, 'salvar o lançamento')).toBe('Algum campo ficou inválido. Confira os dados e tente de novo.');
  });

  it('sem nada útil, usa a ação', () => {
    expect(errorMessage(new Error('x'), 'excluir a meta')).toBe('Não deu para excluir a meta. Tente de novo.');
  });
});
