import Link from 'next/link';
import { ChevronRight, CircleAlert } from 'lucide-react';
import type { PaymentsStatus } from '@/services/dashboard.service';
import { formatCurrency } from '@/utils/currency';

/** "2 contas atrasadas, R$ 320,00": a primeira coisa a resolver, no topo do Início. */
export function OverdueNotice({ status }: { status?: PaymentsStatus }) {
  // As de meses anteriores continuam atrasadas depois que o mês vira.
  const overdue = [...(status?.previousOpenItems ?? []), ...(status?.openItems ?? [])].filter(
    (i) => i.isOverdue && i.type === 'EXPENSE',
  );
  if (overdue.length === 0) return null;
  const total = overdue.reduce((sum, i) => sum + Number(i.amount), 0);

  return (
    <Link
      href="#para-fazer-agora"
      className="flex min-h-11 items-center gap-3 rounded-2xl bg-danger/10 px-4 py-2.5 text-sm transition-theme hover:bg-danger/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <CircleAlert className="h-[18px] w-[18px] shrink-0 text-danger" strokeWidth={1.9} />
      <span className="min-w-0 flex-1">
        <span className="font-semibold text-danger">
          {overdue.length === 1 ? '1 conta atrasada' : `${overdue.length} contas atrasadas`}
        </span>
        , <span className="font-num font-semibold">{formatCurrency(total)}</span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5 font-semibold">
        Ver e pagar <ChevronRight className="h-4 w-4" />
      </span>
    </Link>
  );
}
