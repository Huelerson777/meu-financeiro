'use client';

import { confirmDialog } from '@/utils/notify';
import { SkeletonRows } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { PiggyBank, Plus, Trash2, Pencil } from 'lucide-react';
import { api } from '@/services/api';
import { formatCurrency } from '@/utils/currency';
import { useInvestmentPositions } from '@/hooks/use-investments';
import { investmentsService, InvestmentPosition } from '@/services/investments.service';
import { InvestModal } from '@/components/investments/invest-modal';
import { EditPositionModal } from '@/components/investments/edit-position-modal';
import { Button } from '@/components/ui/button';

import { PageTitle3D } from '@/components/three/page-title';
import { InvestmentCityScene } from '@/components/three/lazy';
import { sliceColor } from '@/components/three/palette';
import { ScenePanel } from '@/components/three/scene-panel';
import { parseDay } from '@/utils/date';
import { ErrorState } from '@/components/ui/error-state';
import { failedToLoad } from '@/utils/query-state';
import { notifyError } from '@/utils/error-message';
const CATEGORY_LABELS: Record<string, string> = {
  FIXED_INCOME: 'Renda fixa',
  STOCK: 'Ação',
  FUND: 'Fundo/FII',
  CRYPTO: 'Criptomoeda',
  REAL_ESTATE: 'Imóvel',
  OTHER: 'Outro',
};

const INDEXER_LABELS: Record<string, string> = {
  CDI: '% do CDI',
  SELIC: '% da Selic',
  IPCA_PLUS: 'IPCA+',
  PREFIXADO: 'Prefixado',
};

interface Contribution {
  id: string;
  date: string;
  amount: number;
  description: string | null;
  fromAccountName: string;
  toAccountName: string;
  toAccountColor: string | null;
}

interface MonthlyItem {
  month: string; // "2026-08"
  total: number;
}

interface ContributionsResponse {
  totalInvested: number;
  monthly: MonthlyItem[];
  contributions: Contribution[];
  investmentAccounts: { id: string; name: string; color: string | null }[];
}

const MONTH_LABELS: Record<string, string> = {
  '01': 'Jan', '02': 'Fev', '03': 'Mar', '04': 'Abr', '05': 'Mai', '06': 'Jun',
  '07': 'Jul', '08': 'Ago', '09': 'Set', '10': 'Out', '11': 'Nov', '12': 'Dez',
};

function formatMonth(key: string) {
  const [year, month] = key.split('-');
  return `${MONTH_LABELS[month] ?? month}/${year}`;
}

export default function InvestmentsPage() {
  const [data, setData] = useState<ContributionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isInvestModalOpen, setIsInvestModalOpen] = useState(false);
  const [editingPosition, setEditingPosition] = useState<InvestmentPosition | null>(null);
  const positionsQuery = useInvestmentPositions();
  const { data: positions, isLoading: positionsLoading, refetch: refetchPositions } = positionsQuery;

  const fetchContributions = () => {
    setLoading(true);
    setFailed(false);
    const params: Record<string, string> = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    return api
      .get('/investments/contributions', { params })
      .then((res) => setData(res.data?.data ?? res.data))
      .catch(() => {
        // Outro período: o valor antigo não vale para o filtro novo.
        setData(null);
        setFailed(true);
      })
      .finally(() => setLoading(false));
  };

  const handleDeletePosition = async (id: string, name: string) => {
    if (!(await confirmDialog(`Excluir "${name}"? Isso também remove o aporte associado.`))) return;
    try {
      await investmentsService.deletePosition(id);
    } catch (err) {
      notifyError(err, 'excluir o investimento');
      return;
    }
    // Excluir a posição também exclui o aporte (Transfer) vinculado — precisa
    // atualizar os dois, não só a lista de posições.
    refetchPositions();
    fetchContributions();
  };

  useEffect(() => {
    fetchContributions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  // A cidade: um prédio por ativo. Quem só faz aporte simples vê um por mês.
  const byAsset = (positions?.length ?? 0) > 0;
  const buildings = byAsset
    ? [...positions!]
        .sort((a, b) => b.current - a.current)
        .slice(0, 16)
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          note: `${formatCurrency(p.current)} (${p.profit >= 0 ? '+' : ''}${p.profitPct.toFixed(1).replace('.', ',')}%)`,
          color: sliceColor(null, i),
          value: p.current,
          invested: p.invested,
        }))
    : [...(data?.monthly ?? [])]
        .sort((a, b) => b.month.localeCompare(a.month))
        .slice(0, 12)
        .map((m, i) => ({ id: m.month, name: formatMonth(m.month), note: formatCurrency(m.total), color: sliceColor(null, i), value: m.total, invested: null }));

  const hasInvestmentAccount = (data?.investmentAccounts?.length ?? 0) > 0;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <PageTitle3D
            kind="investments"
            subtitle="Histórico dos seus aportes mensais. É o mesmo valor que aparece no card “Investido” do Início."
          >
            Investimentos
          </PageTitle3D>
        </div>
        <Button onClick={() => setIsInvestModalOpen(true)} className="gap-1.5">
          <Plus className="w-4 h-4" />
          Novo aporte
        </Button>
      </div>

      <div className="tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-4 mb-8 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="investments-f1" className="block text-xs font-medium text-foreground mb-1">De</label>
          <input id="investments-f1"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-11 px-3 border border-input rounded-md bg-transparent text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <div>
          <label htmlFor="investments-f2" className="block text-xs font-medium text-foreground mb-1">Até</label>
          <input id="investments-f2"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-11 px-3 border border-input rounded-md bg-transparent text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </div>
        {(startDate || endDate) && (
          <button
            onClick={() => { setStartDate(''); setEndDate(''); }}
            className="text-sm text-primary hover:underline pb-2"
          >
            Limpar período
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonRows rows={3} label="Carregando investimentos" className="py-4" />
      ) : failed ? (
        <ErrorState what="seus investimentos" onRetry={() => { fetchContributions(); refetchPositions(); }} />
      ) : !hasInvestmentAccount ? (
        <div className="tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-10 flex flex-col items-center text-center gap-3">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
            <PiggyBank className="w-7 h-7 text-primary" />
          </div>
          <h2 className="text-lg font-semibold">Nenhuma conta de investimento ainda</h2>
          <p className="text-sm text-foreground max-w-md">
            Cadastre uma conta do tipo &ldquo;Investimento&rdquo; na aba Contas e depois use
            o botão &ldquo;Novo aporte&rdquo; acima. Os aportes aparecem aqui
            sozinhos.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-4">
            <p className="text-sm text-muted-foreground">Total investido (histórico)</p>
            <p className="font-num mt-1 text-4xl font-bold tracking-tight text-primary">{formatCurrency(data?.totalInvested ?? 0)}</p>
          </div>

          {!positionsLoading && buildings.length > 0 && (
            <ScenePanel
              className="mb-6"
              hint={byAsset ? 'Cada prédio é um ativo. A cinta marca quanto você investiu.' : 'Cada prédio é um mês de aporte. Quanto mais alto, maior o valor.'}
            >
              <InvestmentCityScene className="h-80 sm:h-[26rem]" buildings={buildings} />
            </ScenePanel>
          )}

          {/* Posições registradas (opcional — quem só usa aporte simples não tem nenhuma aqui) */}
          <div className="tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] overflow-hidden mb-8">
            <div className="p-6 pb-0">
              <h2 className="font-semibold mb-1">Minhas posições</h2>
              <p className="text-xs text-foreground mb-4">
                Ativos registrados com &ldquo;Registrar ativo&rdquo; em &ldquo;Novo aporte&rdquo;. Renda fixa e ações/fundos com ticker têm o valor atualizado sozinho.
              </p>
            </div>
            {positionsLoading ? (
              <SkeletonRows rows={3} label="Carregando posições" className="px-6 pb-4" />
            ) : failedToLoad(positionsQuery) ? (
              <ErrorState compact what="suas posições" onRetry={() => refetchPositions()} />
            ) : !positions || positions.length === 0 ? (
              <p className="text-sm text-foreground p-6 pt-0">
                Nenhuma posição registrada ainda. Clique em &ldquo;Novo aporte&rdquo; e escolha &ldquo;Registrar ativo&rdquo;.
              </p>
            ) : (
              <>
              <ul className="divide-y divide-border md:hidden">
                {positions.map((p) => (
                  <li key={p.id} className="flex flex-col gap-2 px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{p.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {CATEGORY_LABELS[p.category] ?? p.category}
                          {(p.ticker || p.indexer) && ` · ${p.ticker || (p.indexer ? `${p.rate ?? ''} ${INDEXER_LABELS[p.indexer]}` : '')}`}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-num text-base font-bold">{formatCurrency(p.current)}</p>
                        <p className={`text-xs font-semibold ${p.profit >= 0 ? 'text-success' : 'text-danger'}`}>
                          {p.profit >= 0 ? '+' : ''}{formatCurrency(p.profit)} ({p.profitPct.toFixed(2).replace('.', ',')}%)
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Investido: {formatCurrency(p.invested)}</span>
                      <div className="flex gap-4">
                        <button onClick={() => setEditingPosition(p)} className="flex items-center gap-1 py-1 font-semibold text-primary">
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                        <button onClick={() => handleDeletePosition(p.id, p.name)} className="flex items-center gap-1 py-1 font-semibold text-danger">
                          <Trash2 className="h-3.5 w-3.5" /> Excluir
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block"><table className="min-w-[640px] w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-foreground">
                    <th className="px-6 py-2 font-medium">Ativo</th>
                    <th className="px-6 py-2 font-medium">Categoria</th>
                    <th className="px-6 py-2 font-medium text-right">Investido</th>
                    <th className="px-6 py-2 font-medium text-right">Atual</th>
                    <th className="px-6 py-2 font-medium text-right">Rendimento</th>
                    <th className="px-6 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.id} className="border-b border-border">
                      <td className="px-6 py-3">
                        {p.name}
                        {(p.ticker || p.indexer) && (
                          <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                            {p.ticker || (p.indexer ? `${p.rate ?? ''} ${INDEXER_LABELS[p.indexer]}` : '')}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3 text-foreground">{CATEGORY_LABELS[p.category] ?? p.category}</td>
                      <td className="px-6 py-3 text-right">{formatCurrency(p.invested)}</td>
                      <td className="px-6 py-3 text-right font-semibold">{formatCurrency(p.current)}</td>
                      <td className={`px-6 py-3 text-right font-semibold ${p.profit >= 0 ? 'text-success' : 'text-danger'}`}>
                        {p.profit >= 0 ? '+' : ''}{formatCurrency(p.profit)} ({p.profitPct.toFixed(2).replace('.', ',')}%)
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            onClick={() => setEditingPosition(p)}
                            className="text-foreground hover:text-primary transition"
                            title="Editar posição"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeletePosition(p.id, p.name)}
                            className="text-foreground hover:text-danger transition"
                            title="Excluir posição"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Resumo mensal */}
            <div className="lg:col-span-1 tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-6">
              <h2 className="font-semibold mb-4">Aportes por mês</h2>
              {(data?.monthly?.length ?? 0) === 0 ? (
                <p className="text-sm text-foreground">Nenhum aporte registrado ainda.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {data!.monthly.map((m) => (
                    <div key={m.month} className="flex items-center justify-between text-sm">
                      <span className="text-foreground">{formatMonth(m.month)}</span>
                      <span className="font-semibold text-primary">
                        {formatCurrency(m.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Extrato detalhado */}
            <div className="lg:col-span-2 tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] overflow-hidden">
              <div className="p-6 pb-0">
                <h2 className="font-semibold mb-4">Extrato de aportes</h2>
              </div>
              {(data?.contributions?.length ?? 0) === 0 ? (
                <p className="text-sm text-foreground p-6 pt-0">
                  Nenhum aporte registrado ainda.
                </p>
              ) : (
                <>
                <ul className="divide-y divide-border md:hidden">
                  {data!.contributions.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{c.description || 'Aporte de Investimento'}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {parseDay(c.date).toLocaleDateString('pt-BR')} · {c.toAccountName}
                        </p>
                      </div>
                      <p className="font-num shrink-0 text-base font-bold text-primary">{formatCurrency(c.amount)}</p>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block"><table className="min-w-[640px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-foreground">
                      <th className="px-6 py-2 font-medium">Data</th>
                      <th className="px-6 py-2 font-medium">Descrição</th>
                      <th className="px-6 py-2 font-medium">Conta</th>
                      <th className="px-6 py-2 font-medium text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.contributions.map((c) => (
                      <tr key={c.id} className="border-b border-border">
                        <td className="px-6 py-3 text-foreground">
                          {parseDay(c.date).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="px-6 py-3">
                          {c.description || 'Aporte de Investimento'}
                        </td>
                        <td className="px-6 py-3">
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor: `${c.toAccountColor ?? '#3b82f6'}20`,
                              color: c.toAccountColor ?? '#3b82f6',
                            }}
                          >
                            {c.toAccountName}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-primary">
                          {formatCurrency(c.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      <InvestModal
        open={isInvestModalOpen}
        onClose={() => setIsInvestModalOpen(false)}
        onCreated={() => {
          fetchContributions();
          refetchPositions();
        }}
      />

      <EditPositionModal
        position={editingPosition}
        onClose={() => setEditingPosition(null)}
        onSaved={() => {
          fetchContributions();
          refetchPositions();
        }}
      />
    </div>
  );
}
