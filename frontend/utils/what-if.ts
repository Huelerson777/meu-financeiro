/*
 * "E se" da Projeção: refaz a conta dos próximos meses com mudanças que ainda
 * não aconteceram. Nada aqui é gravado.
 */

export interface WhatIf {
  /** Quanto entraria a mais por mês, a partir do mês que vem. */
  more: number;
  /** Quanto sairia a menos por mês, a partir do mês que vem. */
  less: number;
  /** Uma compra à vista. */
  purchase: number;
  /** Em qual mês da projeção ela acontece (0 = o mês atual). */
  purchaseAt: number;
}

export const NO_CHANGE: WhatIf = { more: 0, less: 0, purchase: 0, purchaseAt: 1 };

export const hasChange = (w: WhatIf) => w.more > 0 || w.less > 0 || w.purchase > 0;

const cents = (n: number) => Math.round(n * 100) / 100;

/** `balances`: o saldo previsto no fim de cada mês, começando no mês atual. */
export function applyWhatIf(balances: number[], w: WhatIf): number[] {
  return balances.map((b, i) => cents(b + (w.more + w.less) * i - (i >= w.purchaseAt ? w.purchase : 0)));
}

/**
 * Primeiro mês em que a compra cabe sem deixar o saldo negativo dali em diante.
 * Devolve -1 se ela não cabe em nenhum mês do período.
 */
export function affordableAt(balances: number[], w: WhatIf): number {
  return balances.findIndex((_, at) =>
    applyWhatIf(balances, { ...w, purchaseAt: at })
      .slice(at)
      .every((b) => b >= 0),
  );
}
