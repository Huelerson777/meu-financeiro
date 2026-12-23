import { describe, expect, it } from 'vitest';
import { moneyPulseOf } from './money-pulse';

describe('moneyPulseOf', () => {
  it('lançamento novo segue o tipo', () => {
    expect(moneyPulseOf({ method: 'post', url: '/transactions', sent: '{"type":"INCOME"}' })).toBe('in');
    expect(moneyPulseOf({ method: 'post', url: '/transactions', sent: '{"type":"EXPENSE"}' })).toBe('out');
  });

  it('pagar algo em aberto usa o tipo que a API devolve', () => {
    const paid = { method: 'patch', url: '/transactions/abc', sent: '{"status":"PAID"}' };
    expect(moneyPulseOf({ ...paid, received: { data: { type: 'INCOME' } } })).toBe('in');
    expect(moneyPulseOf({ ...paid, received: { data: { type: 'EXPENSE' } } })).toBe('out');
  });

  it('cartão é saída; transferência e meta só mudam de lugar', () => {
    expect(moneyPulseOf({ method: 'post', url: '/cards/1/purchases' })).toBe('out');
    expect(moneyPulseOf({ method: 'patch', url: '/cards/installments/9/pay' })).toBe('out');
    expect(moneyPulseOf({ method: 'patch', url: '/cards/installments/pay-batch' })).toBe('out');
    expect(moneyPulseOf({ method: 'post', url: '/accounts/transfer' })).toBe('move');
    expect(moneyPulseOf({ method: 'post', url: '/goals/1/contribute' })).toBe('move');
  });

  it('o resto não mexe em dinheiro', () => {
    expect(moneyPulseOf({ method: 'get', url: '/transactions' })).toBeNull();
    expect(moneyPulseOf({ method: 'delete', url: '/transactions/1' })).toBeNull();
    expect(moneyPulseOf({ method: 'patch', url: '/transactions/1', sent: '{"categoryId":null}' })).toBeNull();
    expect(moneyPulseOf({ method: 'post', url: '/transactions/parse', sent: '{"text":"mercado"}' })).toBeNull();
    expect(moneyPulseOf({ method: 'patch', url: '/cards/installments/9/unpay' })).toBeNull();
  });
});
