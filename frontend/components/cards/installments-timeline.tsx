'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { Money } from '@/components/dashboard/month-story';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Dim, Story } from '@/components/ui/story';
import { fetchAllTransactions } from '@/services/transactions.service';
import { cn } from '@/utils/cn';
import { formatCurrency, formatCurrencyRound } from '@/utils/currency';
import { buildInstallmentsAhead, type PendingTx } from '@/utils/installments-ahead';
import { failedToLoad } from '@/utils/query-state';

/*
 * "Quando as parcelas acabam": os degraus do que ainda falta pagar, mês a mês,
 * e a faixa de cada compra até a última parcela. Vale para cartão e fora dele.
 */

const FEW = 5;

const list = (names: string[]) => (names.length < 3 ? names.join(' e ') : `${names[0]} e mais ${names.length - 1}`);

export function InstallmentsTimeline() {
  const query = useQuery({
    queryKey: ['transactions', 'installments-ahead'],
    queryFn: () => fetchAllTransactions<PendingTx>({ type: 'EXPENSE', status: 'PENDING' }),
  });
  const [focus, setFocus] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  if (failedToLoad(query)) {
    return (
      <Card className="mt-6">
        <ErrorState compact what="suas parcelas" onRetry={() => query.refetch()} />
      </Card>
    );
  }
  const ahead = query.data ? buildInstallmentsAhead(query.data, new Date()) : null;
  if (!ahead) return null;

  const { months, purchases, left, relief } = ahead;
  const max = Math.max(...months.map((m) => m.total));
  const last = months[months.length - 1];
  const shown = all ? purchases : purchases.slice(0, FEW);
  // com muitos meses, só alguns rótulos cabem sem encostar
  const every = Math.ceil(months.length / 6);

  return (
    <Card className="tech-edge mt-6">
      <CardHeader>
        <CardTitle>Quando as parcelas acabam</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div>
          <Story>
            <Dim>Em</Dim> {relief.label} <Dim>passam a sobrar</Dim> <Money value={relief.amount} className="text-primary" /> <Dim>por mês.</Dim>
          </Story>
          <p className="mt-1.5 text-sm text-muted-foreground">
            É quando {relief.names.length > 1 ? 'acabam' : 'acaba'} {list(relief.names)}. Faltam {formatCurrency(left)} no total, até {last.label}.
          </p>
        </div>

        <div role="img" aria-label={`Parcelas por mês: ${months.map((m) => `${m.label}, ${formatCurrency(m.total)}`).join('; ')}`}>
          <div className="flex h-36 items-end gap-[3px] sm:gap-1.5">
            {months.map((m, i) => (
              <div key={m.label} className="group relative flex h-full min-w-0 flex-1 items-end">
                <div
                  className={cn('w-full origin-bottom rounded-t-lg bg-gradient-to-t from-primary/25 to-primary transition-opacity duration-300', focus && i > (purchases.find((p) => p.id === focus)?.endsAt ?? 0) && 'opacity-30')}
                  style={{ height: `${max > 0 ? Math.max(m.total > 0 ? 3 : 0, (m.total / max) * 78) : 0}%` }}
                />
                {(i === 0 || (i > 0 && m.total !== months[i - 1].total && months.length <= 8)) && (
                  <span className={cn('font-num pointer-events-none absolute left-0 whitespace-nowrap text-xs font-semibold text-foreground', i > 0 && 'hidden sm:block')} style={{ bottom: `calc(${(m.total / max) * 78}% + 6px)` }}>
                    {formatCurrencyRound(m.total)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-[3px] sm:gap-1.5">
            {months.map((m, i) => (
              <span key={m.label} className="min-w-0 flex-1 whitespace-nowrap text-xs text-muted-foreground">{i % every === 0 ? m.label : ''}</span>
            ))}
          </div>
        </div>

        <ul className="flex flex-col gap-4">
          {shown.map((p) => (
            <li key={p.id} onPointerEnter={(e) => e.pointerType === 'mouse' && setFocus(p.id)} onPointerLeave={() => setFocus(null)}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-sm font-semibold">{p.name}</span>
                <span className="font-num shrink-0 text-sm font-bold">
                  {formatCurrency(p.monthly)}
                  <span className="font-medium text-muted-foreground"> por mês</span>
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/[0.06]">
                <div
                  className="h-full rounded-full bg-primary transition-[filter] duration-200"
                  style={{ width: `${((p.endsAt + 1) / months.length) * 100}%`, backgroundColor: p.color ?? undefined, filter: focus === p.id ? 'brightness(1.25)' : undefined }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.remaining === 1 ? 'Falta 1 parcela' : `Faltam ${p.remaining} parcelas`} de {p.totalCount}, a última em {months[p.endsAt].label}
              </p>
            </li>
          ))}
        </ul>
        {purchases.length > FEW && (
          <Button variant="ghost" className="-ml-3 self-start" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-300', all && 'rotate-180')} /> {all ? 'Mostrar menos' : `Ver as ${purchases.length} compras`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
