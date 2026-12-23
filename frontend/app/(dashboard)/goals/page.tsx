'use client';

import { confirmDialog } from '@/utils/notify';
import { notifyError } from '@/utils/error-message';
import { SkeletonRows } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { useList, useRefreshAll, useRefreshWarning } from '@/hooks/use-list';
import { failedToLoad } from '@/utils/query-state';
import { Target, Plus, Trash2, Pencil } from 'lucide-react';
import { api } from '@/services/api';
import { formatCurrency, formatCurrencyRound } from '@/utils/currency';
import { Ring } from '@/components/ui/ring';
import { Story, Dim } from '@/components/ui/story';
import { Money } from '@/components/dashboard/month-story';
import { Modal, ModalCloseButton } from '@/components/ui/modal';

import { PageTitle3D } from '@/components/three/page-title';
import { GoalVaultsScene } from '@/components/three/lazy';
import { toast } from 'sonner';
import { emitMoneyPulse } from '@/utils/money-pulse';
import { parseDay } from '@/utils/date';
import { ErrorState } from '@/components/ui/error-state';
interface Goal {
  id: string;
  name: string;
  targetAmount: number | string;
  currentAmount: number | string;
  deadline: string | null;
}

export default function GoalsPage() {
  const goalsQuery = useList<Goal>(['goals'], '/goals');
  const goals = goalsQuery.data ?? [];
  const loading = goalsQuery.isLoading;
  const failed = failedToLoad(goalsQuery);
  useRefreshWarning(goalsQuery, 'atualizar suas metas');
  const refreshAll = useRefreshAll();

  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [deadline, setDeadline] = useState('');

  const [contributeGoal, setContributeGoal] = useState<Goal | null>(null);
  const [contributeAmount, setContributeAmount] = useState('');
  const [contributing, setContributing] = useState(false);

  const handleOpenCreate = () => {
    setEditingId(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('');
    setDeadline('');
    setIsModalOpen(true);
  };

  const handleEdit = (g: Goal) => {
    setEditingId(g.id);
    setName(g.name);
    setTargetAmount(g.targetAmount.toString());
    setCurrentAmount(g.currentAmount.toString());
    setDeadline(g.deadline ? g.deadline.split('T')[0] : '');
    setIsModalOpen(true);
  };

  const handleDelete = async (g: Goal) => {
    if (!(await confirmDialog(`Excluir a meta "${g.name}"?`))) return;
    try {
      await api.delete(`/goals/${g.id}`);
      refreshAll();
    } catch (err) {
      notifyError(err, 'excluir a meta');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload: any = {
        name,
        targetAmount: parseFloat(targetAmount || '0'),
        currentAmount: parseFloat(currentAmount || '0'),
      };
      // Na edição, prazo apagado precisa ir como null: sem o campo, o antigo ficaria.
      if (deadline || editingId) payload.deadline = deadline || null;

      if (editingId) {
        await api.patch(`/goals/${editingId}`, payload);
      } else {
        await api.post('/goals', payload);
      }

      setIsModalOpen(false);
      refreshAll();
    } catch (err: any) {
      notifyError(err, 'salvar a meta');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeGoal) return;
    setContributing(true);
    try {
      const amount = parseFloat(contributeAmount || '0');
      await api.post(`/goals/${contributeGoal.id}/contribute`, { amount });
      const before = Number(contributeGoal.currentAmount);
      const goal = Number(contributeGoal.targetAmount);
      if (before < goal && before + amount >= goal) {
        toast.success(`Meta "${contributeGoal.name}" concluída. Parabéns!`);
        emitMoneyPulse('in');
      }
      setContributeGoal(null);
      setContributeAmount('');
      refreshAll();
    } catch (err) {
      notifyError(err, 'guardar o valor na meta');
    } finally {
      setContributing(false);
    }
  };

  // As que ainda estão enchendo vêm primeiro; no máximo o que cabe sem apertar.
  const vaults = [...goals]
    .sort((a, b) => Number(Number(a.currentAmount) >= Number(a.targetAmount)) - Number(Number(b.currentAmount) >= Number(b.targetAmount)))
    .slice(0, narrow ? 3 : 6)
    .map((g) => ({ id: g.id, name: g.name, progress: Number(g.targetAmount) > 0 ? Number(g.currentAmount) / Number(g.targetAmount) : 0 }));

  const daysUntil = (deadline: string | null) => {
    if (!deadline) return null;
    const diff = parseDay(deadline).getTime() - new Date().setHours(0, 0, 0, 0);
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-4">
        <PageTitle3D kind="goals">Metas</PageTitle3D>
        <button
          onClick={handleOpenCreate}
          className="btn-sheen inline-flex h-10 shrink-0 whitespace-nowrap items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.18),0_6px_14px_-6px_hsl(var(--primary)/0.55)] transition-theme hover:-translate-y-px hover:brightness-110 active:scale-[0.97]"
        >
          <Plus className="h-4 w-4" /> Nova meta
        </button>
      </div>
      {!loading && goals.length > 0 && (() => {
        const saved = goals.reduce((s, g) => s + Number(g.currentAmount), 0);
        const target = goals.reduce((s, g) => s + Number(g.targetAmount), 0);
        const done = goals.filter((g) => Number(g.currentAmount) >= Number(g.targetAmount)).length;
        return (
          <div className="mb-8">
            <Story className="max-w-3xl">
              <Dim>Você já juntou</Dim> <Money value={saved} className="text-primary" /> <Dim>dos</Dim> <Money value={target} />{' '}
              <Dim>
                {goals.length === 1 ? 'da sua meta' : `das suas ${goals.length} metas`}
                {done > 0 ? `, e ${done} ${done === 1 ? 'já foi concluída' : 'já foram concluídas'}.` : '.'}
              </Dim>
            </Story>
          </div>
        );
      })()}

      {loading ? (
        <SkeletonRows rows={3} label="Carregando metas" className="py-4" />
      ) : failed ? (
        <ErrorState what="suas metas" onRetry={() => goalsQuery.refetch()} />
      ) : goals.length === 0 ? (
        <div className="tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-10 flex flex-col items-center text-center gap-3">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
            <Target className="w-7 h-7 text-primary" />
          </div>
          <h2 className="text-lg font-semibold">Nenhuma meta cadastrada</h2>
          <p className="text-sm text-foreground max-w-md">
            Crie sua primeira meta, tipo &quot;Viagem&quot; ou &quot;Reserva de emergência&quot;, e acompanhe o progresso.
          </p>
        </div>
      ) : (
        <>
          {/* Os números de cada cofre estão nos cards logo abaixo; a cena é um atalho visual. */}
          <div aria-hidden className="tech-edge relative mb-4 overflow-hidden rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86]">
            <GoalVaultsScene
              className="h-64 sm:h-80"
              vaults={vaults}
              wide={!narrow}
              onSelect={(id) => {
                const goal = goals.find((g) => g.id === id);
                if (goal && Number(goal.currentAmount) < Number(goal.targetAmount)) setContributeGoal(goal);
              }}
            />
            <p className="pointer-events-none absolute left-5 top-4 text-xs text-muted-foreground sm:left-6 sm:top-5">
              Toque em um cofre para guardar.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {goals.map((g) => {
              const target = Number(g.targetAmount);
              const current = Number(g.currentAmount);
              const pct = target > 0 ? Math.min((current / target) * 100, 100) : 0;
              const days = daysUntil(g.deadline);
              const isComplete = current >= target;

              return (
                <div key={g.id} className="group relative flex gap-4 tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-5 sm:p-6">
                  <Ring value={pct / 100} size={72} thickness={6} color={isComplete ? 'hsl(var(--success))' : undefined} aria-label={`${pct.toFixed(0)}% da meta`}>
                    <span className="font-num text-base font-bold leading-none">{pct.toFixed(0)}%</span>
                  </Ring>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display min-w-0 break-words text-lg font-bold leading-tight tracking-tight">{g.name}</h3>
                      <div className="-mr-2 -mt-1 flex shrink-0 gap-0.5 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                        <button onClick={() => handleEdit(g)} aria-label={`Editar ${g.name}`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-theme hover:bg-primary/10 hover:text-primary">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDelete(g)} aria-label={`Excluir ${g.name}`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-theme hover:bg-danger/10 hover:text-danger">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-0.5 text-sm text-muted-foreground">
                      <span className="font-num font-semibold text-foreground">{formatCurrency(current)}</span> de {formatCurrency(target)}
                    </p>

                    {/* O que fazer para chegar: quanto por mês até o prazo */}
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {isComplete
                        ? 'Meta concluída.'
                        : g.deadline && days !== null && days > 0
                          ? (() => {
                              const months = Math.max(1, Math.ceil(days / 30));
                              return (
                                <>
                                  Faltam <span className="font-num font-semibold text-foreground">{formatCurrencyRound(target - current)}</span>
                                  {' · '}
                                  <span className="font-semibold text-primary">{formatCurrencyRound((target - current) / months)}/mês</span> até{' '}
                                  {parseDay(g.deadline).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '')}
                                </>
                              );
                            })()
                          : g.deadline && days !== null && days <= 0
                            ? <span className="font-semibold text-warning">Prazo vencido · faltam {formatCurrencyRound(target - current)}</span>
                            : <>Faltam <span className="font-num font-semibold text-foreground">{formatCurrencyRound(target - current)}</span> · sem prazo</>}
                    </p>

                    {!isComplete && (
                      <button
                        onClick={() => setContributeGoal(g)}
                        className="mt-3 inline-flex h-9 w-fit items-center gap-1.5 rounded-full bg-primary/10 px-4 text-sm font-semibold text-primary transition-theme hover:bg-primary hover:text-primary-foreground active:scale-[0.98]"
                      >
                        <Plus className="h-4 w-4" /> Guardar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Criar/Editar Meta */}
      {isModalOpen && (
        <Modal onClose={() => setIsModalOpen(false)} className="max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl font-bold tracking-tight">
                {editingId ? 'Editar Meta' : 'Nova Meta'}
              </h2>
              <ModalCloseButton />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="goals-f1" className="block text-sm font-medium mb-1">Nome da meta</label>
                <input id="goals-f1"
                  type="text" required placeholder="Ex: Viagem para a praia"
                  value={name} onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label htmlFor="goals-f2" className="block text-sm font-medium mb-1">Valor alvo (R$)</label>
                <input id="goals-f2"
                  type="number" step="0.01" required
                  value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label htmlFor="goals-f3" className="block text-sm font-medium mb-1">Valor já guardado (R$)</label>
                <input id="goals-f3"
                  type="number" step="0.01"
                  value={currentAmount} onChange={(e) => setCurrentAmount(e.target.value)}
                  placeholder="0,00"
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label htmlFor="goals-f4" className="block text-sm font-medium mb-1">Prazo (opcional)</label>
                <input id="goals-f4"
                  type="date"
                  value={deadline} onChange={(e) => setDeadline(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">
                  Cancelar
                </button>
                <button
                  type="submit" disabled={isSubmitting}
                  className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Criar Meta'}
                </button>
              </div>
            </form>
        </Modal>
      )}

      {/* Modal Adicionar Valor */}
      {contributeGoal && (
        <Modal onClose={() => setContributeGoal(null)} className="max-w-sm p-6">
            <div className="flex justify-between items-center mb-1">
              <h2 className="font-display text-xl font-bold tracking-tight">Adicionar valor</h2>
              <ModalCloseButton />
            </div>
            <p className="text-sm text-foreground mb-5">
              Na meta <strong>{contributeGoal.name}</strong>
            </p>

            <form onSubmit={handleContribute} className="space-y-4">
              <div>
                <label htmlFor="goals-f5" className="block text-sm font-medium mb-1">Valor (R$)</label>
                <input id="goals-f5"
                  type="number" step="0.01" required autoFocus
                  value={contributeAmount} onChange={(e) => setContributeAmount(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">
                  Cancelar
                </button>
                <button
                  type="submit" disabled={contributing}
                  className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
                >
                  {contributing ? 'Salvando...' : 'Adicionar'}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}