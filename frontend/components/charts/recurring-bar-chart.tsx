'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip } from '@/components/dashboard/chart-tooltips';

interface RecurringBarChartProps {
  data: { label: string; month: number; year: number }[];
  /** Toque numa barra: mostra aquele mês. */
  onPick: (month: { month: number; year: number }) => void;
}

export default function RecurringBarChart({ data, onPick }: RecurringBarChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 8, left: 4, right: 8 }}
        onClick={(e: any) => {
          const p = e?.activePayload?.[0]?.payload;
          if (p) onPick({ month: p.month, year: p.year });
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}mil` : String(v))} />
        <RechartsTooltip content={<ChartTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }} />
        <Bar dataKey="Contas fixas" stackId="a" fill="hsl(var(--primary))" cursor="pointer" />
        <Bar dataKey="Parcelas" stackId="a" fill="hsl(var(--warning))" radius={[4, 4, 0, 0]} cursor="pointer" />
      </BarChart>
    </ResponsiveContainer>
  );
}
