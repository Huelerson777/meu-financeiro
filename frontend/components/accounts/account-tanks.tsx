'use client';

import { useQuery } from '@tanstack/react-query';
import { LiquidTanksScene } from '@/components/three/lazy';
import { sliceColor } from '@/components/three/palette';
import { ScenePanel } from '@/components/three/scene-panel';
import { useNarrow } from '@/hooks/use-narrow';
import { api } from '@/services/api';
import { listOf } from '@/utils/api-list';
import { formatCurrency, formatCurrencyRound } from '@/utils/currency';
import { toLocalISODate } from '@/utils/date';

interface TankAccount {
  id: string;
  name: string;
  balance: number;
  color?: string;
}

interface TransferItem {
  accountId: string;
  amount: number | string;
  status: string;
  transfer?: { toId?: string } | null;
}

/** Transferências deste mês, somadas por par de contas. */
function useMonthFlows() {
  const now = new Date();
  const params = {
    type: 'TRANSFER,INVESTMENT',
    startDate: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
    endDate: toLocalISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    limit: 100,
  };
  // só enfeita a cena: se falhar, os reservatórios aparecem sem o fluxo
  const { data = [] } = useQuery({
    queryKey: ['transactions', 'month-flows', params],
    queryFn: () => api.get('/transactions', { params }).then((r) => listOf<TransferItem>(r.data)),
    refetchOnMount: 'always',
  });
  const pairs = new Map<string, { from: string; to: string; total: number }>();
  data.forEach((t) => {
    const to = t.transfer?.toId;
    if (!to || t.status === 'PENDING' || t.status === 'CANCELLED') return;
    const key = `${t.accountId}>${to}`;
    const pair = pairs.get(key) ?? { from: t.accountId, to, total: 0 };
    pair.total += Number(t.amount);
    pairs.set(key, pair);
  });
  return [...pairs.values()].sort((a, b) => b.total - a.total);
}

/** As contas como reservatórios de vidro: o nível é o saldo, e o que foi transferido no mês corre entre eles. */
export function AccountTanks({ accounts, onSelect }: { accounts: TankAccount[]; onSelect: (id: string) => void }) {
  const narrow = useNarrow();
  const flows = useMonthFlows();
  const shown = [...accounts].sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, narrow ? 3 : 6);
  const top = Math.max(1, ...shown.map((a) => a.balance));
  const name = (id: string) => accounts.find((a) => a.id === id)?.name;
  const known = flows.filter((f) => name(f.from) && name(f.to));

  return (
    <div className="mb-4 flex flex-col gap-3">
      <ScenePanel hint="O nível é o saldo de cada conta. Toque em uma para achar na lista.">
        <LiquidTanksScene
          className="h-60 sm:h-80"
          kind="tank"
          narrow={narrow}
          onSelect={onSelect}
          flows={known.slice(0, 4)}
          tanks={shown.map((a, i) => ({
            id: a.id,
            name: a.name,
            note: narrow ? formatCurrencyRound(a.balance) : formatCurrency(a.balance),
            color: sliceColor(a.color, i),
            // raiz: com a proporção direta, uma conta grande secaria as outras
            level: a.balance < 0 ? 0.08 : Math.sqrt(a.balance / top) * 0.9,
            alert: a.balance < 0,
          }))}
        />
      </ScenePanel>
      {known.length > 0 && (
        <p className="px-1 text-sm leading-relaxed text-muted-foreground">
          Transferido neste mês:{' '}
          {known.slice(0, 4).map((f, i) => (
            <span key={`${f.from}${f.to}`}>
              {i > 0 && ' · '}
              {name(f.from)} para {name(f.to)}, <span className="font-num font-semibold text-foreground">{formatCurrency(f.total)}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
