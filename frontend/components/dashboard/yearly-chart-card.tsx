'use client';

import { useEffect, useState } from 'react';
import { Move3d } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { YearlyAreaChart } from '@/components/charts/lazy';
import { Segmented } from '@/components/ui/segmented';
import { YearlyRibbons } from '@/components/three/lazy';
import { formatCurrency } from '@/utils/currency';
import { cn } from '@/utils/cn';

interface MonthPoint {
  month: string;
  receitas: number;
  despesas: number;
  investido?: number;
}

// color3d: a mesma cor em hex para as fitas 3D
const SERIES = [
  { key: 'receitas', label: 'Receitas', color: 'hsl(155 62% 32%)', color3d: '#1f8a66' },
  { key: 'despesas', label: 'Despesas', color: 'hsl(8 62% 50%)', color3d: '#c9553f' },
  { key: 'investido', label: 'Investido', color: 'hsl(200 55% 45%)', color3d: '#3488b2' },
] as const;

type View = '2d' | '3d';
const VIEW_KEY = 'poupay:yearly-view';

type SeriesKey = (typeof SERIES)[number]['key'];

/**
 * Evolução do ano: totais por série (clicáveis para ligar/desligar) e curvas
 * suaves mês a mês — em 2D (padrão, melhor para ler valores) ou em fitas 3D.
 * A escolha 2D/3D fica salva no navegador.
 */
export function YearlyChartCard({ year, data }: { year: number; data: MonthPoint[] }) {
  const [hidden, setHidden] = useState<SeriesKey[]>([]);
  const [view, setView] = useState<View>('2d');
  useEffect(() => {
    if (localStorage.getItem(VIEW_KEY) === '3d') setView('3d');
  }, []);
  const pickView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* navegação privada sem storage: só não lembra */
    }
  };
  const toggle = (k: SeriesKey) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  const totals = (k: SeriesKey) => data.reduce((s, m) => s + Number(m[k] ?? 0), 0);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Evolução Anual {year}</CardTitle>
          {view === '3d' && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Move3d className="h-3.5 w-3.5" /> Arraste para girar · passe o mouse (ou toque) para ver o mês
            </p>
          )}
        </div>
        <Segmented<View>
          size="sm"
          aria-label="Ver a evolução anual em 2D ou 3D"
          value={view}
          onChange={pickView}
          options={[
            { value: '2d', label: '2D' },
            { value: '3d', label: '3D' },
          ]}
        />
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {SERIES.map((s) => {
            const off = hidden.includes(s.key);
            return (
              <button
                key={s.key}
                onClick={() => toggle(s.key)}
                aria-pressed={!off}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-left transition-theme active:scale-[0.97]',
                  off ? 'border-border bg-transparent opacity-50' : 'border-border/70 bg-card shadow-soft hover:-translate-y-px',
                )}
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                <span>
                  <span className="block text-xs leading-none text-muted-foreground">{s.label}</span>
                  <span className="font-num mt-1 block text-sm font-bold leading-none">{formatCurrency(totals(s.key))}</span>
                </span>
              </button>
            );
          })}
        </div>

        {view === '3d' ? (
          <div className="mt-4 rounded-2xl bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.10),transparent_70%)]">
            <YearlyRibbons
              className="aspect-[16/10] max-h-[340px] min-h-[200px] w-full touch-pan-y"
              months={data.map((m) => m.month)}
              hidden={hidden}
              series={SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color3d, values: data.map((m) => Number(m[s.key] ?? 0)) }))}
            />
          </div>
        ) : (
          <div className="mt-4 h-64">
            <YearlyAreaChart data={data} visible={SERIES.filter((s) => !hidden.includes(s.key))} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
