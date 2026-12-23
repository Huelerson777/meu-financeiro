'use client';

import { ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useRefreshAll, useSyncOnOpen } from '@/hooks/use-list';
import { OverdueNotice } from '@/components/dashboard/overdue-notice';
import { notifyError } from '@/utils/error-message';
import { useRouter } from 'next/navigation';
import { TrendingUp, TrendingDown, PiggyBank, Wallet } from 'lucide-react';
import {
  DndContext, DragOverlay, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { Card } from '@/components/ui/card';
import { SummaryCard } from '@/components/dashboard/summary-card';
import { SortableWidget } from '@/components/dashboard/sortable-widget';
import { TransactionDetailModal } from '@/components/dashboard/transaction-detail-modal';
import { useCashFlowReport } from '@/hooks/use-reports';
import { useBudgets } from '@/hooks/use-budgets';
import { useMonthlyLimit } from '@/hooks/use-monthly-limit';
import { PaymentsStatusCard } from '@/components/dashboard/payments-status-card';
import { GoalsSummaryCard } from '@/components/dashboard/goals-summary-card';
import { YearlyChartCard } from '@/components/dashboard/yearly-chart-card';
import { AccountBalancesCard } from '@/components/dashboard/account-balances-card';
import { CategoryDonutCard } from '@/components/dashboard/category-donut-card';
import { ResultCard } from '@/components/dashboard/result-card';
import { RecentTransactionsCard } from '@/components/dashboard/recent-transactions-card';
import { NetWorthCard } from '@/components/dashboard/net-worth-card';
import { InsightsHero } from '@/components/dashboard/insights-hero';
import { View3DCard } from '@/components/dashboard/view-3d-card';
import { YearFlightButton } from '@/components/dashboard/year-flight';
import { SpendingUniverseButton } from '@/components/dashboard/spending-universe';
import { buildUniverse } from '@/utils/spending-universe';
import { buildFlight } from '@/utils/year-flight';
import { useSceneStore } from '@/stores/scene-store';
import { RetrospectiveBanner } from '@/components/summary/retrospective';
import { PageTitle3D } from '@/components/three/page-title';
import { AiQuickAddCard } from '@/components/dashboard/ai-quick-add-card';
import { WidgetPicker, useDashboardWidgetOrder, WIDGET_SPANS } from '@/components/dashboard/widget-picker';
import { MonthSwitcher } from '@/components/ui/month-switcher';
import { AccountVisibilityPicker, useHiddenAccountIds } from '@/components/dashboard/account-visibility-picker';
import { PaymentModal } from '@/components/cards/payment-modal';
import { confirmDialog } from '@/utils/notify';
import {
  useDashboardSummary,
  useDashboardExpensesByCategory,
  useDashboardPaymentsStatus,
  useGoalsSummary,
  useNetWorthTrend,
} from '@/hooks/use-dashboard';
import { useAccounts } from '@/hooks/use-accounts';
import { PaymentsStatusItem } from '@/services/dashboard.service';
import { formatCurrency } from '@/utils/currency';
import { api } from '@/services/api';
import { fetchAllTransactions } from '@/services/transactions.service';
import { useAuthStore } from '@/stores/auth-store';
import { ErrorState } from '@/components/ui/error-state';
import { failedToLoad } from '@/utils/query-state';

// Saudação de acordo com o horário local do usuário
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardPage() {
  const router = useRouter();
  // Pagar, lançar ou pular mexe em saldo, metas e patrimônio, não só no resumo.
  const refreshAll = useRefreshAll();
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());

  // ITEM 4 — passa month/year para que o hook realmente filtre no backend
  const summaryQuery = useDashboardSummary({ month: selectedMonth, year: selectedYear });
  const { data, isLoading } = summaryQuery;
  const categoryQuery = useDashboardExpensesByCategory({ month: selectedMonth, year: selectedYear });
  const { data: categoryData, isLoading: catLoading } = categoryQuery;
  const paymentsQuery = useDashboardPaymentsStatus({ month: selectedMonth, year: selectedYear });
  const { data: paymentsStatus, isLoading: paymentsLoading } = paymentsQuery;
  const prevDate = new Date(selectedYear, selectedMonth - 2, 1);
  const prevParams = { month: prevDate.getMonth() + 1, year: prevDate.getFullYear() };
  const { data: prevData } = useDashboardSummary(prevParams);
  const { data: prevCategoryData } = useDashboardExpensesByCategory(prevParams);
  const goalsQuery = useGoalsSummary();
  const { data: goalsSummary, isLoading: goalsLoading } = goalsQuery;
  const netWorthQuery = useNetWorthTrend(12);
  const { data: netWorthData, isLoading: netWorthLoading } = netWorthQuery;
  const accountsQuery = useAccounts();
  const { data: accountsData, isLoading: accountsLoading } = accountsQuery;

  // A busca rápida pediu uma cena, mas não há com o que montá-la: dizer por quê.
  const wanted = useSceneStore((s) => s.wanted);
  const want = useSceneStore((s) => s.want);
  useEffect(() => {
    if ((wanted !== 'flight' && wanted !== 'universe') || isLoading || catLoading) return;
    const ready = wanted === 'flight' ? buildFlight(data?.monthlyFlow ?? []) : buildUniverse(categoryData, undefined, new Map());
    if (ready) return;
    want(null);
    // sem resposta do servidor não dá para dizer que está vazio; o aviso de erro já está na tela
    if (!(wanted === 'flight' ? data : categoryData)) return;
    toast.info(wanted === 'flight' ? 'O voo aparece quando o ano tiver lançamentos.' : 'O universo aparece quando o mês tiver saídas.');
  }, [wanted, want, isLoading, catLoading, data, categoryData]);

  // Sem os números, dizer "nada lançado" ou "tudo em dia" seria mentira.
  const retryFailed = () =>
    [summaryQuery, categoryQuery, paymentsQuery, goalsQuery, netWorthQuery, accountsQuery]
      .filter(failedToLoad)
      .forEach((q) => q.refetch());
  const orError = (query: { data: unknown; isLoading: boolean }, what: string, content: ReactNode) =>
    failedToLoad(query) ? (
      <Card>
        <ErrorState compact what={what} onRetry={retryFailed} />
      </Card>
    ) : (
      content
    );
  const { hiddenIds: hiddenAccountIds, setHiddenIds: setHiddenAccountIds } = useHiddenAccountIds();
  const { limit: monthlyLimit, setLimit: setMonthlyLimit } = useMonthlyLimit();
  const { data: budgetList } = useBudgets(selectedMonth, selectedYear);
  const budgetMap = new Map((budgetList ?? []).map((b) => [b.categoryId, b.amount]));
  const monthStartStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
  const monthEndStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(new Date(selectedYear, selectedMonth, 0).getDate()).padStart(2, '0')}`;
  const { data: monthCashFlow } = useCashFlowReport({ startDate: monthStartStr, endDate: monthEndStr });
  const { order, setOrder } = useDashboardWidgetOrder();
  const firstName = useAuthStore((s) => s.user?.name)?.split(' ')[0];

  const dragSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  // Enquanto um widget está sendo arrastado, o card original fica só como um
  // "buraco" no lugar (ver SortableWidget) e um clone flutuante do mesmo
  // tamanho (DragOverlay, abaixo) segue o cursor — é isso que evita o grid
  // esticar/pular durante o arraste mesmo com cards de tamanhos bem diferentes,
  // sem abrir mão do reordenar "empurrando" os outros (arrayMove) que é o
  // comportamento intuitivo de arrastar-e-soltar.
  const [activeWidgetId, setActiveWidgetId] = useState<string | null>(null);
  const [activeWidgetWidth, setActiveWidgetWidth] = useState<number | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveWidgetId(String(event.active.id));
    setActiveWidgetWidth(event.active.rect.current.initial?.width ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveWidgetId(null);
    setActiveWidgetWidth(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = order.indexOf(String(active.id));
    const newIndex = order.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    setOrder(arrayMove(order, oldIndex, newIndex));
  };

  // Gera (de forma idempotente) o lançamento pendente do mês corrente pra
  // cada conta fixa ativa, assim que o Dashboard é aberto.
  useSyncOnOpen('/recurring-bills/sync');

  // Clique numa barra do gráfico de categoria leva pra Transações já filtrado
  const goToCategoryTransactions = (categoryId: string | null) => {
    if (!categoryId) return;
    const monthStr = String(selectedMonth).padStart(2, '0');
    const startDate = `${selectedYear}-${monthStr}-01`;
    const endDate = new Date(selectedYear, selectedMonth, 0).toISOString().split('T')[0];
    router.push(`/transactions?categoryId=${categoryId}&startDate=${startDate}&endDate=${endDate}`);
  };

  // ITEM 1 — modal de detalhamento ao clicar em Receitas/Despesas
  const [detailModal, setDetailModal] = useState<{ type: 'INCOME' | 'EXPENSE' } | null>(null);
  const [allTransactions, setAllTransactions] = useState<any[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);

  const openDetail = async (type: 'INCOME' | 'EXPENSE') => {
    setDetailModal({ type });
    setTransactionsLoading(true);
    try {
      const monthStr = String(selectedMonth).padStart(2, '0');
      const startDate = `${selectedYear}-${monthStr}-01`;
      const endDate = new Date(selectedYear, selectedMonth, 0).toISOString().split('T')[0];
      // A API já filtra por tipo, status pago e mês/ano selecionados no
      // Dashboard; o filtro de status abaixo é só uma rede de segurança.
      const list = await fetchAllTransactions({ type, status: 'PAID', startDate, endDate });
      setAllTransactions(list.filter((t: any) => t.status === 'PAID'));
    } catch (err) {
      setAllTransactions([]);
      setDetailModal(null);
      notifyError(err, 'carregar os lançamentos');
    } finally {
      setTransactionsLoading(false);
    }
  };

  const detailTransactions = detailModal ? allTransactions : [];

  // Pagar/receber um item em aberto direto pela lista de "Pago x Em Aberto"
  const [payingItem, setPayingItem] = useState<PaymentsStatusItem | null>(null);

  const handleConfirmPayment = async (accountId: string, date: string, amount: number) => {
    if (!payingItem) return;
    if (payingItem.kind === 'installment') {
      await api.patch(`/cards/installments/${payingItem.id}/pay`, { accountId, date });
    } else {
      // Transação avulsa: só troca o status — a data original é mantida
      // pra não "mudar de mês" o que já foi lançado em fevereiro, por exemplo.
      // O valor pode ser ajustado aqui (útil pra contas fixas que variam mês a mês).
      await api.patch(`/transactions/${payingItem.id}`, { status: 'PAID', accountId, amount });
    }
  };

  // Conta fixa que não existe neste mês (ex: futebol): exclui o lançamento do mês e o backend
  // registra o mês como pulado, então ela não é recriada — e volta normal no mês seguinte.
  const handleSkipRecurring = async (item: PaymentsStatusItem) => {
    if (!(await confirmDialog(`Pular "${item.description}" neste mês? Ela volta normalmente no próximo mês.`))) return;
    try {
      await api.delete(`/transactions/${item.id}`);
      toast.success('Conta pulada neste mês.');
      refreshAll();
    } catch (err) {
      notifyError(err, 'pular esta conta');
    }
  };

  const handlePaymentSuccess = () => {
    toast.success(payingItem?.type === 'INCOME' ? 'Recebimento registrado.' : 'Pagamento registrado.');
    setPayingItem(null);
    refreshAll();
  };

  const monthlyFlow = data?.monthlyFlow ?? [];
  const sortedCategoryData = categoryData ? [...categoryData].sort((a, b) => b.total - a.total) : [];
  const sortedAccountBalances = accountsData
    ? accountsData.items
        .filter((acc) => !hiddenAccountIds.includes(acc.id))
        .sort((a, b) => Number(b.currentBalance) - Number(a.currentBalance))
    : [];

  // categoria que mais estourou o orçamento do mês (se houver)
  const budgetAlert = (() => {
    let worst: { name: string; over: number; pct: number } | null = null;
    sortedCategoryData.forEach((c) => {
      const budget = c.categoryId ? budgetMap.get(c.categoryId) : undefined;
      if (budget && c.total > budget && (!worst || c.total - budget > worst.over)) {
        worst = { name: c.name, over: c.total - budget, pct: Math.round((c.total / budget) * 100) };
      }
    });
    return worst;
  })();

  const hideAccountFromChart = (accountId: string) => {
    setHiddenAccountIds([...hiddenAccountIds, accountId]);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho + navegação de mês */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <PageTitle3D
            kind="home"
            subtitle={
              <span className="block first-letter:uppercase">
                {currentDate.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
            }
          >
            {getGreeting()}{firstName ? `, ${firstName}` : ''}
          </PageTitle3D>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <MonthSwitcher
            month={selectedMonth}
            year={selectedYear}
            onChange={(m, y) => {
              setSelectedMonth(m);
              setSelectedYear(y);
            }}
          />

          <YearFlightButton year={selectedYear} months={data?.monthlyFlow ?? []} />
          <SpendingUniverseButton
            universe={buildUniverse(categoryData, prevCategoryData, budgetMap)}
            month={selectedMonth}
            year={selectedYear}
            onOpenCategory={goToCategoryTransactions}
          />
          <WidgetPicker />
        </div>
      </div>

      {/* O aviso leva ao cartão "Para fazer agora": sem ele na tela, não há para onde ir. */}
      {order.includes('paymentsStatus') && <OverdueNotice status={paymentsStatus} />}

      <RetrospectiveBanner seasonal />

      {order.includes('aiQuickAdd') && (
        <AiQuickAddCard
          variant="bar"
          onSuccess={() => {
            refreshAll();
          }}
        />
      )}

      {!isLoading && !paymentsLoading && (failedToLoad(summaryQuery) || failedToLoad(paymentsQuery)) ? (
        <ErrorState what="o seu mês" onRetry={retryFailed} />
      ) : (
      <InsightsHero
        isLoading={isLoading || paymentsLoading}
        month={selectedMonth}
        year={selectedYear}
        income={data?.totalIncome ?? 0}
        expense={data?.totalExpense ?? 0}
        leftovers={data?.leftovers ?? 0}
        invested={data?.totalInvested ?? 0}
        openExpenseTotal={paymentsStatus?.openExpenseTotal ?? 0}
        openIncomeTotal={paymentsStatus?.openIncomeTotal ?? 0}
        previousResult={prevData ? prevData.totalIncome - prevData.totalExpense : undefined}
        openExpenseCount={paymentsStatus?.openItems.filter((i) => i.type === 'EXPENSE').length ?? 0}
        overdueCount={paymentsStatus?.openItems.filter((i) => i.isOverdue && i.type === 'EXPENSE').length ?? 0}
        nextDue={
          paymentsStatus?.openItems
            .filter((i) => i.type === 'EXPENSE' && !i.isOverdue)
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null
        }
        expenseChangePct={data?.comparison?.expenseChangePct}
        topCategory={sortedCategoryData[0] ?? null}
        dailyFlow={monthCashFlow?.series}
        openItems={paymentsStatus?.openItems}
        budgetAlert={budgetAlert}
        limit={monthlyLimit}
        onChangeLimit={setMonthlyLimit}
      />
      )}

      {/* Cada widget abaixo pode ser ocultado em "Personalizar" e reordenado
          arrastando pelo ícone que aparece no canto ao passar o mouse. */}
      {(() => {
        const widgetContent: Record<string, ReactNode> = {
          aiQuickAdd: (
            <AiQuickAddCard
              onSuccess={() => {
                refreshAll();
              }}
            />
          ),
          income: (
            <SummaryCard
              label="Receitas" value={data?.totalIncome} icon={TrendingUp} tone="success" isLoading={isLoading}
              onClick={() => openDetail('INCOME')} changePct={data?.comparison?.incomeChangePct}
            />
          ),
          expense: (
            <SummaryCard
              label="Despesas" value={data?.totalExpense} icon={TrendingDown} tone="danger" isLoading={isLoading}
              onClick={() => openDetail('EXPENSE')} changePct={data?.comparison?.expenseChangePct} invertChangeTone
            />
          ),
          invested: (
            <SummaryCard
              label="Investido" value={data?.totalInvested} icon={PiggyBank} isLoading={isLoading}
              changePct={data?.comparison?.investedChangePct}
            />
          ),
          leftovers: (
            // Saldo das contas do dia a dia (sem investimentos) no fim do mês —
            // não confundir com a "Sobra do mês" (receitas − despesas) do topo.
            <SummaryCard
              label="Disponível nas contas"
              value={data?.leftovers}
              icon={Wallet}
              tone={(data?.leftovers ?? 0) < 0 ? 'danger' : 'default'}
              isLoading={isLoading}
              changePct={data?.comparison?.leftoversChangePct}
              compareLabel="vs. mês anterior"
            />
          ),
          paymentsStatus: orError(
            paymentsQuery,
            'suas contas em aberto',
            <PaymentsStatusCard status={paymentsStatus} isLoading={paymentsLoading} onPay={setPayingItem} onSkip={handleSkipRecurring} />,
          ),
          netWorth: orError(netWorthQuery, 'seu patrimônio', <NetWorthCard points={netWorthData} isLoading={netWorthLoading} />),
          goalsSummary: orError(goalsQuery, 'suas metas', <GoalsSummaryCard summary={goalsSummary} isLoading={goalsLoading} />),
          balanceChart: orError(summaryQuery, 'o resultado do mês', (
            <ResultCard
              income={data?.totalIncome ?? 0}
              expense={data?.totalExpense ?? 0}
              invested={data?.totalInvested ?? 0}
              result={(data?.totalIncome ?? 0) - (data?.totalExpense ?? 0)}
              previousResult={prevData ? prevData.totalIncome - prevData.totalExpense : undefined}
              isLoading={isLoading}
            />
          )),
          yearlyChart: orError(summaryQuery, 'o gráfico do ano', <YearlyChartCard year={selectedYear} data={monthlyFlow} />),
          view3d: orError(summaryQuery, 'a visão 3D', <View3DCard categories={categoryData} months={monthlyFlow} isLoading={isLoading || catLoading} />),
          categoryChart: orError(categoryQuery, 'seus gastos por categoria', (
            <CategoryDonutCard
              data={categoryData}
              previous={prevCategoryData}
              budgets={budgetMap}
              isLoading={catLoading}
              month={selectedMonth}
              year={selectedYear}
              onSelect={goToCategoryTransactions}
            />
          )),
          recentTransactions: <RecentTransactionsCard />,
          accountBalances: orError(accountsQuery, 'suas contas', (
            <AccountBalancesCard
              allAccounts={accountsData?.items ?? []}
              accounts={sortedAccountBalances}
              isLoading={accountsLoading}
              onHide={hideAccountFromChart}
              onOpen={() => router.push('/accounts')}
            />
          )),
        };

        const visibleOrder = order.filter((key) => widgetContent[key] && key !== 'aiQuickAdd');

        return (
          <DndContext
            sensors={dragSensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={visibleOrder} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 lg:grid-cols-4">
                {visibleOrder.map((key, index) => (
                  <SortableWidget key={key} id={key} index={index} span={WIDGET_SPANS[key]}>
                    {widgetContent[key]}
                  </SortableWidget>
                ))}
              </div>
            </SortableContext>
            <DragOverlay>
              {activeWidgetId && (
                <div style={activeWidgetWidth ? { width: activeWidgetWidth } : undefined}>
                  {widgetContent[activeWidgetId]}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        );
      })()}

      <TransactionDetailModal
        open={!!detailModal}
        onClose={() => setDetailModal(null)}
        title={detailModal?.type === 'INCOME' ? 'Receitas' : 'Despesas'}
        monthLabel={`${['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][selectedMonth - 1]} de ${selectedYear}`}
        transactions={detailTransactions}
        loading={transactionsLoading}
        tone={detailModal?.type === 'INCOME' ? 'success' : 'danger'}
      />

      {payingItem && (
        <PaymentModal
          title={payingItem.type === 'INCOME' ? 'Confirmar recebimento' : 'Pagar conta'}
          description={payingItem.description}
          amount={payingItem.amount}
          category={payingItem.category}
          amountEditable={payingItem.kind === 'transaction'}
          kind={payingItem.type === 'INCOME' ? 'receive' : 'pay'}
          defaultAccountId={payingItem.accountId}
          onClose={() => setPayingItem(null)}
          onSuccess={handlePaymentSuccess}
          onConfirm={handleConfirmPayment}
        />
      )}
    </div>
  );
}