'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { SingleValueTooltip } from '@/components/dashboard/chart-tooltips';

export default function CategoryPieChart({ slices }: { slices: { name: string; value: number; color: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={slices} dataKey="value" nameKey="name" innerRadius={66} outerRadius={96} paddingAngle={2} cornerRadius={5} stroke="none">
          {slices.map((s, i) => (
            <Cell key={i} fill={s.color} />
          ))}
        </Pie>
        <RechartsTooltip content={<SingleValueTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
