'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Box, CalendarDays, Plus } from 'lucide-react';
import { Money } from '@/components/dashboard/month-story';
import { MonthReliefScene } from '@/components/three/lazy';
import { PageTitle3D } from '@/components/three/page-title';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { MonthSwitcher } from '@/components/ui/month-switcher';
import { Segmented } from '@/components/ui/segmented';
import { SkeletonBlock } from '@/components/ui/skeleton';
import { Dim, Story } from '@/components/ui/story';
import { useAccounts } from '@/hooks/use-accounts';
import { useDashboardPaymentsStatus } from '@/hooks/use-dashboard';
import { fetchAllTransactions } from '@/services/transactions.service';
import { useQuickCommandStore } from '@/stores/quick-command-store';
import { cn } from '@/utils/cn';
import { formatCurrency, formatCurrencyRound } from '@/utils/currency';
import { parseDay, todayLocalISO, toLocalISODate } from '@/utils/date';
import { buildMonthCalendar, type CalendarDay, type CalendarEntry, type CalendarTx } from '@/utils/month-calendar';
import { failedToLoad } from '@/utils/query-state';

const WEEK = [
  ['Dom', 'domingo'], ['Seg', 'segunda'], ['Ter', 'terça'], ['Qua', 'quarta'], ['Qui', 'quinta'], ['Sex', 'sexta'], ['Sáb', 'sábado'],
] as const;

type View = 'grid' | 'relief';

/** O que o leitor de tela ouve em cada quadrado. */
function describe(d: CalendarDay) {
  const parts = [`Dia ${d.day}`];
  if (d.isToday) parts.push('hoje');
  if (d.spent > 0) parts.push(`saiu ${formatCurrency(d.spent)}`);
  if (d.received > 0) parts.push(`entrou ${formatCurrency(d.received)}`);
  if (d.due > 0) parts.push(`${d.overdue ? 'atrasado' : 'a pagar'} ${formatCurrency(d.due)}`);
  if (d.entries.length === 0) parts.push('nada lançado');
  return parts.join(', ');
}

export default function CalendarPage() {
  const router = useRouter();
  const today = todayLocalISO();
  const now = parseDay(today);
  const [{ month, year }, setCursor] = useState({ month: now.getMonth() + 1, year: now.getFullYear() });
  const [picked, setPicked] = useState(today);
  const [view, setView] = useState<View>('grid');
  const setDraft = useQuickCommandStore((s) => s.setDraft);

  const startDate = toLocalISODate(new Date(year, month - 1, 1));
  const endDate = toLocalISODate(new Date(year, month, 0));
  const paidQuery = useQuery({
    queryKey: ['transactions', 'calendar', startDate, endDate],
    queryFn: () => fetchAllTransactions<CalendarTx>({ status: 'PAID', startDate, endDate }),
  });
  const openQuery = useDashboardPaymentsStatus({ month, year });
  const accountsQuery = useAccounts();
  const queries = [paidQuery, openQuery, accountsQuery];
  const failed = queries.filter(failedToLoad);
  const loading = queries.some((q) => q.isLoading);

  const calendar = useMemo(() => {
    const hidden = new Set((accountsQuery.data?.items ?? []).filter((a) => !a.includeInDashboard).map((a) => a.id));
    return buildMonthCalendar(month, year, paidQuery.data ?? [], openQuery.data?.openItems ?? [], today, hidden);
  }, [month, year, paidQuery.data, openQuery.data, accountsQuery.data, today]);

  // o dia escolhido é de outro mês: mostra hoje, ou o primeiro dia
  const selected = calendar.days.find((d) => d.iso === picked) ?? calendar.days.find((d) => d.isToday) ?? calendar.days[0];
  const { topDay, quietDays, passedDays } = calendar;

  const launch = () => {
    setDraft({ type: 'EXPENSE', description: '', amount: 0, date: selected.iso });
    router.push('/transactions?new=1');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = calendar.days[selected.day - 1 + by];
    if (!next) return;
    setPicked(next.iso);
    document.getElementById(`dia-${next.iso}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageTitle3D kind="recurring" subtitle="O mês dia a dia: o que entrou, o que saiu e o que ainda vence.">
          Calendário
        </PageTitle3D>
        <div className="flex flex-wrap items-center gap-2">
          <MonthSwitcher month={month} year={year} onChange={(m, y) => setCursor({ month: m, year: y })} />
          <Segmented<View>
            aria-label="Como ver o mês"
            value={view}
            onChange={setView}
            options={[
              { value: 'grid', label: 'Grade', icon: CalendarDays },
              { value: 'relief', label: 'Relevo', icon: Box },
            ]}
          />
        </div>
      </div>

      {failed.length > 0 ? (
        <ErrorState what="o seu calendário" onRetry={() => failed.forEach((q) => q.refetch())} />
      ) : (
        <>
          {!loading && (
            <Story className="max-w-3xl">
              {topDay ? (
                <>
                  Dia {topDay.day} <Dim>foi quando mais saiu dinheiro:</Dim> <Money value={topDay.spent} />
                  <Dim>.</Dim>{' '}
                  {quietDays > 0 && (
                    <>
                      <Dim>Em</Dim> {quietDays} <Dim>de {passedDays} {passedDays === 1 ? 'dia' : 'dias'} não saiu nada.</Dim>
                    </>
                  )}
                </>
              ) : (
                <Dim>{passedDays > 0 ? 'Nenhuma saída neste mês até agora.' : 'Este mês ainda não começou. Veja o que já tem data para vencer.'}</Dim>
              )}
            </Story>
          )}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            {/* sem inclinar com o mouse: aqui a pessoa mira em quadrados pequenos */}
            <Card className="tech-edge min-w-0" data-tilt={undefined}>
              <CardContent className="p-3 pt-3 sm:p-5 sm:pt-5">
                {loading ? (
                  <SkeletonBlock label="Carregando o calendário" className="h-[26rem] sm:h-[34rem]" />
                ) : view === 'relief' ? (
                  <>
                    <MonthReliefScene
                      className="h-[20rem] sm:h-[36rem]"
                      days={calendar.days}
                      offset={calendar.offset}
                      selected={selected.iso}
                      onSelect={setPicked}
                    />
                    <p className="px-2 pt-2 text-xs text-muted-foreground">
                      Quanto mais alto o bloco, mais saiu no dia. Os blocos transparentes ainda vão vencer.
                    </p>
                  </>
                ) : (
                  <>
                    <div aria-hidden className="grid grid-cols-7 gap-1 pb-2 sm:gap-1.5">
                      {WEEK.map(([short]) => (
                        <span key={short} className="text-center text-xs font-medium text-muted-foreground">{short}</span>
                      ))}
                    </div>
                    <div role="group" aria-label="Dias do mês" onKeyDown={onKeyDown} className="grid grid-cols-7 gap-1 sm:gap-1.5">
                      {calendar.days.map((d) => (
                        <DayCell key={d.iso} day={d} column={d.day === 1 ? calendar.offset + 1 : undefined} selected={d.iso === selected.iso} onSelect={() => setPicked(d.iso)} />
                      ))}
                    </div>
                    <div aria-hidden className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 pt-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-8 rounded-full bg-gradient-to-r from-primary/10 to-primary/60" /> Mais escuro, mais saiu
                      </span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" /> Entrou</span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-warning" /> Vence</span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-danger" /> Atrasado</span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {!loading && <DayPanel key={selected.iso} day={selected} onLaunch={launch} />}
          </div>
        </>
      )}
    </div>
  );
}

function DayCell({ day: d, column, selected, onSelect }: { day: CalendarDay; column?: number; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      id={`dia-${d.iso}`}
      onClick={onSelect}
      aria-label={describe(d)}
      aria-pressed={selected}
      aria-current={d.isToday ? 'date' : undefined}
      tabIndex={selected ? 0 : -1}
      style={{
        gridColumnStart: column,
        animationDelay: `${d.day * 12}ms`,
        backgroundColor: d.heat > 0 ? `hsl(var(--primary) / ${(0.08 + d.heat * 0.42).toFixed(3)})` : undefined,
      }}
      className={cn(
        'relative flex aspect-square min-h-11 min-w-0 animate-rise flex-col rounded-xl p-1.5 text-left transition-theme focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:aspect-auto sm:h-24 sm:rounded-2xl sm:p-2.5',
        d.heat === 0 && 'bg-foreground/[0.03] hover:bg-foreground/[0.07]',
        selected && 'ring-2 ring-primary',
      )}
    >
      <span className="flex items-center justify-between gap-1">
        <span className={cn('font-num text-[13px] font-semibold leading-none sm:text-sm', d.isToday && 'flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 text-primary-foreground', d.isFuture && 'text-muted-foreground')}>
          {d.day}
        </span>
        <span className="hidden gap-1 sm:flex">
          {d.received > 0 && <span className="h-2 w-2 rounded-full bg-success" />}
          {d.due > 0 && <span className={cn('h-2 w-2 rounded-full', d.overdue ? 'bg-danger' : 'bg-warning')} />}
        </span>
      </span>
      {/* no celular só cabem os sinais; os valores ficam no painel do dia */}
      <span className="mt-auto flex gap-1 sm:hidden">
        {d.received > 0 && <span className="h-1.5 w-1.5 rounded-full bg-success" />}
        {d.due > 0 && <span className={cn('h-1.5 w-1.5 rounded-full', d.overdue ? 'bg-danger' : 'bg-warning')} />}
      </span>
      <span className="mt-auto hidden min-w-0 flex-col sm:flex">
        {d.spent > 0 && <span className="font-num truncate text-[13px] font-bold">{formatCurrencyRound(d.spent)}</span>}
        {d.due > 0 && (
          <span className={cn('font-num truncate text-xs font-semibold', d.overdue ? 'text-danger' : 'text-warning')}>{formatCurrencyRound(d.due)}</span>
        )}
      </span>
    </button>
  );
}

const STATE: Record<CalendarEntry['state'], string | null> = { done: null, open: 'Em aberto', overdue: 'Atrasado' };

function DayPanel({ day, onLaunch }: { day: CalendarDay; onLaunch: () => void }) {
  const date = parseDay(day.iso);
  return (
    <Card className="tech-edge animate-rise lg:sticky lg:top-24">
      <CardContent className="p-5 pt-5 sm:p-6 sm:pt-6">
        <h2 className="font-display text-lg font-bold tracking-tight">
          {day.isToday ? 'Hoje' : `Dia ${day.day}`}
          <span className="font-medium text-muted-foreground">, {WEEK[date.getDay()][1]}</span>
        </h2>
        <div aria-live="polite">
          {day.entries.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{day.isFuture ? 'Nada marcado para este dia.' : 'Nada lançado neste dia.'}</p>
          ) : (
            <ul className="mt-3 max-h-[24rem] divide-y divide-border/70 overflow-y-auto">
              {day.entries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-muted-foreground/50" style={e.color ? { backgroundColor: e.color } : undefined} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{e.description}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {STATE[e.state] && (
                          <span className={cn('font-semibold', e.state === 'overdue' ? 'text-danger' : 'text-warning')}>
                            {STATE[e.state]}
                            {e.detail && ' · '}
                          </span>
                        )}
                        {e.detail}
                      </p>
                    </div>
                  </div>
                  <span className={cn('font-num shrink-0 text-sm font-bold', e.type === 'INCOME' && 'text-success')}>
                    {e.type === 'INCOME' ? '+ ' : ''}{formatCurrency(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button variant="soft" className="mt-4 w-full" onClick={onLaunch}>
          <Plus className="h-4 w-4" /> Lançar neste dia
        </Button>
      </CardContent>
    </Card>
  );
}
