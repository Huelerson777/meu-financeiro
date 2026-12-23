'use client';

import { useId } from 'react';
import { RotateCcw, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dim, Story } from '@/components/ui/story';
import { Money } from '@/components/dashboard/month-story';
import { formatCurrencyRound } from '@/utils/currency';
import { affordableAt, applyWhatIf, hasChange, NO_CHANGE, type WhatIf } from '@/utils/what-if';

/*
 * "E se": a pessoa arrasta e vê o futuro mudar no gráfico de cima. Serve para
 * decidir com calma e não grava nada.
 */

interface Props {
  value: WhatIf;
  onChange: (next: WhatIf) => void;
  months: { key: string; label: string }[];
  balances: number[];
  /** Receita mensal esperada: dá a escala dos controles. */
  income: number;
}

const STEP = 50;

function Slider({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        <output htmlFor={id} className="font-num text-sm font-bold">
          {formatCurrencyRound(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={STEP}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${formatCurrencyRound(value)} por mês`}
        className="range-slider mt-1 w-full"
        style={{ '--fill': `${(value / max) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

export function WhatIfCard({ value, onChange, months, balances, income }: Props) {
  const purchaseId = useId();
  const set = (patch: Partial<WhatIf>) => onChange({ ...value, ...patch });
  const max = Math.max(1000, Math.ceil((income * 0.5) / 500) * 500);
  const changed = hasChange(value);

  const last = months.length - 1;
  const result = applyWhatIf(balances, value);
  const gain = result[last] - balances[last];
  const fitsAt = value.purchase > 0 ? affordableAt(balances, value) : 0;
  const purchaseAt = Math.min(value.purchaseAt, last);
  const hurts = value.purchase > 0 && result.slice(purchaseAt).some((b) => b < 0);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="flex items-center gap-2">
          <WandSparkles className="h-4 w-4 text-primary" /> E se…
        </CardTitle>
        {changed && (
          <Button variant="ghost" size="sm" onClick={() => onChange(NO_CHANGE)}>
            <RotateCcw className="h-3.5 w-3.5" /> Recomeçar
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="flex min-w-0 flex-col gap-5">
          <Slider label="Entrasse mais por mês" value={value.more} max={max} onChange={(more) => set({ more })} />
          <Slider label="Saísse menos por mês" value={value.less} max={max} onChange={(less) => set({ less })} />
          <div>
            <Label htmlFor={purchaseId}>Você comprasse algo à vista de</Label>
            <Input
              id={purchaseId}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="Ex: 3500"
              value={value.purchase || ''}
              onChange={(e) => set({ purchase: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1.5"
            />
            {value.purchase > 0 && (
              <div role="group" aria-label="Mês da compra" className="scrollbar-none -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 py-0.5">
                {months.map((m, i) => (
                  <Chip key={m.key} active={i === purchaseAt} onClick={() => set({ purchaseAt: i })}>
                    {m.label}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        </div>

        <div aria-live="polite" className="flex flex-col justify-center rounded-2xl bg-primary/[0.06] p-5">
          {!changed ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Arraste os controles e veja o futuro mudar no gráfico. Nada aqui altera seus lançamentos.
            </p>
          ) : (
            <>
              <Story>
                <Dim>Em {months[last].label} você teria</Dim>{' '}
                <Money value={result[last]} className={result[last] < 0 ? 'text-danger' : 'text-primary'} />
                <Dim>
                  {Math.abs(gain) < 1 ? (
                    ', o mesmo que no ritmo de hoje.'
                  ) : (
                    <>
                      , <Money value={Math.abs(gain)} /> {gain > 0 ? 'a mais' : 'a menos'} que no ritmo de hoje.
                    </>
                  )}
                </Dim>
              </Story>
              {value.purchase > 0 && (
                <p className="mt-3 text-sm text-muted-foreground">
                  {!hurts
                    ? `A compra cabe em ${months[purchaseAt].label} sem deixar o saldo negativo.`
                    : fitsAt < 0
                      ? 'Essa compra deixaria o saldo negativo em qualquer mês deste período.'
                      : `Em ${months[purchaseAt].label} o saldo ficaria negativo. A compra cabe a partir de ${months[fitsAt].label}.`}
                </p>
              )}
              {value.purchase > 0 && hurts && fitsAt >= 0 && (
                <Button variant="soft" className="mt-3 self-start" onClick={() => set({ purchaseAt: fitsAt })}>
                  Mudar para {months[fitsAt].label}
                </Button>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
