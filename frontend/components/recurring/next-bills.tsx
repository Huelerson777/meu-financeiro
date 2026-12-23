'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BillsOrbitScene } from '@/components/three/lazy';
import { sliceColor } from '@/components/three/palette';
import { ScenePanel } from '@/components/three/scene-panel';
import { Button } from '@/components/ui/button';
import { Dim, Story } from '@/components/ui/story';
import { useNarrow } from '@/hooks/use-narrow';
import { api } from '@/services/api';
import { listOf } from '@/utils/api-list';
import { formatCurrency } from '@/utils/currency';
import { dayMonth, toLocalISODate } from '@/utils/date';
import { nextBills, type BillEntry, type FixedBill } from '@/utils/next-bills';

const when = (n: number) =>
  n < -1 ? `venceu há ${-n} dias` : n === -1 ? 'venceu ontem' : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `vence em ${n} dias`;
const value = (amount: number | null) => (amount === null ? 'valor variável' : formatCurrency(amount));

/** O que cada conta fixa já lançou neste mês, para saber quais foram pagas. */
function useMonthEntries(today: Date) {
  const params = {
    type: 'EXPENSE',
    startDate: toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: toLocalISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    limit: 100,
  };
  // sem a resposta, a ordem sai só pelo dia do vencimento
  return useQuery({
    queryKey: ['transactions', 'month-bills', params],
    queryFn: () => api.get('/transactions', { params }).then((r) => listOf<BillEntry & { recurringMonth?: string | null }>(r.data)),
    refetchOnMount: 'always',
  }).data?.filter((e) => !e.recurringMonth || e.recurringMonth.startsWith(params.startDate.slice(0, 7)));
}

/** As contas fixas em órbita, com a próxima a vencer na frente. */
export function NextBills({ bills }: { bills: FixedBill[] }) {
  const narrow = useNarrow();
  const [today] = useState(() => new Date());
  const [pickedId, setPickedId] = useState<string | null>(null);
  const list = nextBills(bills, today, useMonthEntries(today)).slice(0, 12);
  const index = Math.max(0, list.findIndex((b) => b.id === pickedId));
  const bill = list[index];
  if (!bill) return null;
  const top = Math.max(1, ...list.map((b) => b.amount ?? 0));
  const step = (by: number) => setPickedId(list[(index + by + list.length) % list.length].id);

  return (
    <section aria-label="Próximas contas fixas" className="mb-6">
      <ScenePanel hint="Na ordem do vencimento. O tamanho acompanha o valor.">
        <BillsOrbitScene
          className="h-72 sm:h-[22rem]"
          narrow={narrow}
          selected={index}
          onSelect={(i) => setPickedId(list[i].id)}
          bills={list.map((b, i) => ({
            id: b.id,
            name: b.name,
            note: `${value(b.amount)}, ${when(b.inDays)}`,
            color: sliceColor(b.color, i),
            size: (b.amount ?? 0) / top,
          }))}
        />
      </ScenePanel>
      <div className="mt-4 flex items-center justify-between gap-4">
        <div aria-live="polite" className="min-w-0">
          <Story className="text-xl sm:text-2xl">
            {bill.name} <Dim>{when(bill.inDays)}{bill.inDays > 1 && `, ${dayMonth(bill.date)}`}:</Dim>{' '}
            <span className={bill.inDays < 0 ? 'text-danger' : undefined}>{value(bill.amount)}</span>
          </Story>
        </div>
        {list.length > 1 && (
          <div className="flex shrink-0 gap-1">
            <Button size="icon" variant="ghost" aria-label="Conta anterior" onClick={() => step(-1)}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Próxima conta" onClick={() => step(1)}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
