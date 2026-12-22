/** O que de fato saiu da conta no pagamento de uma parcela: o valor dela menos o estorno que a abateu. */
export function paidAmount(installment: { amount: unknown; creditApplied?: unknown }): number {
  return Math.round((Number(installment.amount) - Number(installment.creditApplied ?? 0)) * 100) / 100;
}
