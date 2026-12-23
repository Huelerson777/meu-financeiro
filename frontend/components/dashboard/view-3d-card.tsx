'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, Move3d } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { DataScene } from '@/components/three/lazy';
import type { MonthBar, Slice } from '@/components/three/data-scene';
import { sliceColor } from '@/components/three/palette';
import { formatCurrency } from '@/utils/currency';

/*
 * "Seu mês em 3D": os gastos por categoria numa rosca 3D (a fatia mais alta é
 * a categoria que mais pesou) e o ano em barras de entradas × saídas. É o
 * mesmo dado dos gráficos 2D, para explorar girando e passando o mouse.
 */

const MAX_SLICES = 6;

type Mode = 'categories' | 'year';

export function View3DCard({
  categories,
  months,
  isLoading,
}: {
  categories: { name: string; total: number; color?: string | null }[] | undefined;
  months: MonthBar[];
  isLoading?: boolean;
}) {
  const [mode, setMode] = useState<Mode>('categories');

  const sorted = [...(categories ?? [])].filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const top = sorted.slice(0, MAX_SLICES);
  const rest = sorted.slice(MAX_SLICES).reduce((s, c) => s + c.total, 0);
  const slices: Slice[] = [
    ...top.map((c) => ({ name: c.name, value: c.total, color: c.color ?? undefined })),
    ...(rest > 0 ? [{ name: 'Outras', value: rest }] : []),
  ];
  const hasYear = months.some((m) => m.receitas > 0 || m.despesas > 0);

  // Mês sem gastos com categoria, mas ano com dados: começa pelo ano (até a pessoa escolher).
  const chose = useRef(false);
  useEffect(() => {
    if (!chose.current && !isLoading && slices.length === 0 && hasYear) setMode('year');
  }, [isLoading, slices.length, hasYear]);
  const pick = (m: Mode) => {
    chose.current = true;
    setMode(m);
  };

  const empty = mode === 'categories' ? slices.length === 0 : !hasYear;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Box className="h-4 w-4 text-primary" /> Seu mês em 3D
          </CardTitle>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Move3d className="h-3.5 w-3.5" /> Arraste para girar · passe o mouse (ou toque) para ver os valores
          </p>
        </div>
        <Segmented<Mode>
          size="sm"
          aria-label="O que mostrar em 3D"
          value={mode}
          onChange={pick}
          options={[
            { value: 'categories', label: 'Categorias' },
            { value: 'year', label: 'Ano' },
          ]}
        />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[300px] rounded-xl" />
        ) : empty ? (
          <div className="flex h-[220px] items-center justify-center text-center text-sm text-muted-foreground">
            {mode === 'categories' ? 'Nenhuma despesa com categoria neste mês ainda.' : 'Sem lançamentos neste ano ainda.'}
          </div>
        ) : (
          <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="relative isolate rounded-2xl bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.12),transparent_70%)]">
              <div aria-hidden className="tech-grid absolute inset-0 -z-10 rounded-2xl" />
              <DataScene key={mode} className="h-[300px] w-full touch-pan-y sm:h-[340px]" mode={mode} slices={slices} months={months} />
            </div>
            {mode === 'categories' ? (
              <ul className="space-y-2 text-sm">
                {slices.map((s, i) => (
                  <li key={s.name + i} className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: sliceColor(s.color, i) }} />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="font-num shrink-0 font-semibold">{formatCurrency(s.value)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#1f8a66]" /> Entradas
                </p>
                <p className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#c9553f]" /> Saídas
                </p>
                <p className="pt-2 text-xs text-muted-foreground">Cada par de barras é um mês. Passe o mouse para ver o valor.</p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
