'use client';

import { notifyAlert, confirmDialog } from '@/utils/notify';
import { notifyError } from '@/utils/error-message';
import { SkeletonRows } from '@/components/ui/skeleton';
import { RecurringOverview } from '@/components/recurring/recurring-overview';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/services/api';
import { formatCurrency } from '@/utils/currency';
import { Modal, ModalCloseButton } from '@/components/ui/modal';

import { PageTitle3D } from '@/components/three/page-title';
import { ErrorState } from '@/components/ui/error-state';
// Datas de vencimento não têm hora — usar toLocaleDateString (fuso local do
// navegador) faria uma data salva como meia-noite UTC (produção roda em UTC)
// aparecer com um dia a menos pra quem está no Brasil (UTC-3). Lê os
// componentes em UTC pra sempre mostrar o dia que foi realmente salvo.
const formatDate = (value: string) => {
  const d = new Date(value);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};

interface RecurringBill {
  id: string;
  description: string;
  categoryId?: string | null;
  category?: { name: string; color: string } | null;
  accountId?: string | null;
  account?: { name: string } | null;
  defaultAmount: number | string | null;
  dueDay: number;
  type?: 'EXPENSE' | 'INCOME';
  isActive: boolean;
}

interface InstallmentItem {
  transactionId: string;
  installmentId: string | null;
  number: number | null;
  amount: number;
  dueDate: string;
  paid: boolean;
  paidAt: string | null;
}

interface InstallmentPurchase {
  installmentGroupId: string;
  description: string;
  categoryId?: string | null;
  category?: { name: string; color: string } | null;
  accountId?: string | null;
  account?: { name: string } | null;
  totalCount: number;
  installmentAmount: number;
  paidCount: number;
  remainingCount: number;
  nextDueDate: string | null;
  items: InstallmentItem[];
}

interface AccountOption {
  id: string;
  name: string;
}

interface CategoryOption {
  id: string;
  name: string;
  color: string;
}

const extractList = (raw: any) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.data)) return raw.data;
  if (Array.isArray(raw.items)) return raw.items;
  if (Array.isArray(raw.data?.items)) return raw.data.items;
  return [];
};

export default function RecurringBillsPage() {
  const [activeTab, setActiveTab] = useState<'recurring' | 'installments'>('recurring');

  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [purchases, setPurchases] = useState<InstallmentPurchase[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const failed = !loading && !loaded;

  // Modal: conta fixa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categoryAutoSuggested, setCategoryAutoSuggested] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [defaultAmount, setDefaultAmount] = useState('');
  const [dueDay, setDueDay] = useState('10');
  const [billType, setBillType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const suggestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal: compra parcelada
  const [isInstallmentModalOpen, setIsInstallmentModalOpen] = useState(false);
  const [isSubmittingInstallment, setIsSubmittingInstallment] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [instDescription, setInstDescription] = useState('');
  const [instCategoryId, setInstCategoryId] = useState('');
  const [instAccountId, setInstAccountId] = useState('');
  const [instValueMode, setInstValueMode] = useState<'installment' | 'total'>('installment');
  const [instAmount, setInstAmount] = useState('');
  const [instTotalAmount, setInstTotalAmount] = useState('');
  const [instTotalCount, setInstTotalCount] = useState('');
  const [instStartNumber, setInstStartNumber] = useState('1');
  const [instFirstDueDate, setInstFirstDueDate] = useState('');

  const handleDescriptionChange = (value: string) => {
    setDescription(value);
    if (suggestTimeoutRef.current) clearTimeout(suggestTimeoutRef.current);
    if (value.trim().length < 3) return;

    suggestTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await api.get('/transactions/suggest-category', { params: { description: value } });
        const suggestion = res.data?.data ?? res.data;
        if (suggestion?.categoryId && (categoryId === '' || categoryAutoSuggested)) {
          setCategoryId(suggestion.categoryId);
          setCategoryAutoSuggested(true);
        }
      } catch {
        // silencioso — sugestão é um "nice to have", não pode travar o formulário
      }
    }, 500);
  };

  const handleCategoryChange = (value: string) => {
    setCategoryId(value);
    setCategoryAutoSuggested(false);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [billsRes, purchasesRes, accRes, catRes] = await Promise.all([
        api.get('/recurring-bills'),
        api.get('/installment-purchases'),
        // Só alimentam o formulário: se falharem, a lista aparece mesmo assim.
        api.get('/accounts', { params: { limit: 100 } }).catch(() => null),
        api.get('/categories').catch(() => null),
      ]);
      setBills(extractList(billsRes.data));
      setPurchases(extractList(purchasesRes.data));
      if (accRes) setAccounts(extractList(accRes.data));
      if (catRes) setCategories(extractList(catRes.data));
      setLoaded(true);
    } catch (err) {
      // Com a lista na tela, ela fica; só avisa que não atualizou.
      if (loaded) notifyError(err, 'atualizar suas contas fixas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenCreate = (type: 'EXPENSE' | 'INCOME' = 'EXPENSE') => {
    setBillType(type);
    setEditingId(null);
    setDescription('');
    setCategoryId('');
    setCategoryAutoSuggested(false);
    setAccountId('');
    setDefaultAmount('');
    setDueDay('10');
    setIsModalOpen(true);
  };

  const handleEdit = (b: RecurringBill) => {
    setEditingId(b.id);
    setDescription(b.description);
    setCategoryId(b.categoryId || '');
    setCategoryAutoSuggested(false);
    setAccountId(b.accountId || '');
    setDefaultAmount(b.defaultAmount != null ? String(b.defaultAmount) : '');
    setDueDay(String(b.dueDay));
    setBillType(b.type ?? 'EXPENSE');
    setIsModalOpen(true);
  };

  const handleTogglePause = async (b: RecurringBill) => {
    try {
      await api.patch(`/recurring-bills/${b.id}`, { isActive: !b.isActive });
      fetchData();
    } catch (err) {
      notifyError(err, 'atualizar a conta fixa');
    }
  };

  const handleDelete = async (b: RecurringBill) => {
    if (!(await confirmDialog(`Tem certeza que deseja excluir a conta fixa "${b.description}"? Os lançamentos já gerados por ela são mantidos, só deixam de ser atualizados automaticamente.`))) return;
    try {
      await api.delete(`/recurring-bills/${b.id}`);
      fetchData();
    } catch (err) {
      notifyError(err, 'excluir a conta fixa');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        description,
        categoryId: categoryId || undefined,
        accountId: accountId || undefined,
        defaultAmount: defaultAmount ? parseFloat(defaultAmount) : undefined,
        dueDay: parseInt(dueDay, 10),
        // só envia o tipo quando não é o padrão (ou ao editar), assim contas fixas comuns seguem iguais
        ...(billType === 'INCOME' || editingId ? { type: billType } : {}),
      };

      if (editingId) {
        await api.patch(`/recurring-bills/${editingId}`, payload);
      } else {
        await api.post('/recurring-bills', payload);
      }

      setIsModalOpen(false);
      // Já cria/atualiza o lançamento do mês corrente pra refletir a mudança na hora.
      await api.post('/recurring-bills/sync').catch(() => {});
      fetchData();
    } catch (err: any) {
      notifyError(err, 'salvar a conta fixa');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenCreateInstallment = () => {
    setEditingGroupId(null);
    setInstDescription('');
    setInstCategoryId('');
    setInstAccountId('');
    setInstValueMode('installment');
    setInstAmount('');
    setInstTotalAmount('');
    setInstTotalCount('');
    setInstStartNumber('1');
    setInstFirstDueDate('');
    setIsInstallmentModalOpen(true);
  };

  const handleEditPurchase = (p: InstallmentPurchase) => {
    // A edição só muda as parcelas em aberto (as já pagas ficam como estão),
    // então o padrão é começar da próxima em aberto. Se não sobrou nenhuma, não
    // tem o que editar.
    const nextOpen = p.items.find((i) => !i.paid);
    if (!nextOpen) {
      notifyAlert('Este parcelamento já está totalmente quitado, não há parcelas em aberto pra editar.');
      return;
    }
    setEditingGroupId(p.installmentGroupId);
    setInstDescription(p.description);
    setInstCategoryId(p.categoryId || '');
    setInstAccountId(p.accountId || '');
    setInstValueMode('installment');
    setInstAmount(String(p.installmentAmount));
    setInstTotalAmount('');
    setInstTotalCount(String(p.totalCount));
    setInstStartNumber(String(nextOpen.number ?? p.paidCount + 1));
    setInstFirstDueDate(nextOpen.dueDate.slice(0, 10));
    setIsInstallmentModalOpen(true);
  };

  const handleDeletePurchase = async (p: InstallmentPurchase) => {
    if (!(await confirmDialog(`Excluir "${p.description}"? Isso remove todas as ${p.items.length} parcelas lançadas (as já pagas devolvem o valor pra conta de onde saíram).`))) return;
    try {
      await api.delete(`/installment-purchases/${p.installmentGroupId}`);
      fetchData();
    } catch (err) {
      notifyError(err, 'excluir o parcelamento');
    }
  };

  const totalInstallmentsNumber = parseInt(instTotalCount, 10);
  const computedInstallmentAmount =
    instValueMode === 'total' && instTotalAmount && totalInstallmentsNumber > 0
      ? Math.round((parseFloat(instTotalAmount) / totalInstallmentsNumber) * 100) / 100
      : null;

  const handleSubmitInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingInstallment(true);
    try {
      const installmentAmount =
        instValueMode === 'total' ? computedInstallmentAmount ?? 0 : parseFloat(instAmount);

      const payload = {
        description: instDescription,
        categoryId: instCategoryId || undefined,
        accountId: instAccountId || undefined,
        installmentAmount,
        totalInstallments: parseInt(instTotalCount, 10),
        startInstallment: instStartNumber ? parseInt(instStartNumber, 10) : undefined,
        firstDueDate: instFirstDueDate,
      };

      if (editingGroupId) {
        await api.patch(`/installment-purchases/${editingGroupId}`, payload);
      } else {
        await api.post('/installment-purchases', payload);
      }

      setIsInstallmentModalOpen(false);
      fetchData();
    } catch (err: any) {
      notifyError(err, 'salvar o parcelamento');
    } finally {
      setIsSubmittingInstallment(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <PageTitle3D kind="recurring">Recorrentes</PageTitle3D>
          <p className="text-sm text-muted-foreground mt-1">
            {activeTab === 'recurring'
              ? 'Cadastre suas contas mensais (aluguel, internet, energia...) e elas aparecem sozinhas em "Em Aberto" todo mês, prontas pra você informar o valor e pagar.'
              : 'Cadastre financiamentos e boletos parcelados (ex: carro, imóvel). As parcelas aparecem em "Em Aberto" no Início, uma por mês, até acabar.'}
          </p>
        </div>
        <button
          onClick={activeTab === 'recurring' ? () => handleOpenCreate() : handleOpenCreateInstallment}
          className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-4 py-2 rounded-md font-medium shadow transition shrink-0"
        >
          {activeTab === 'recurring' ? '+ Nova Recorrente' : '+ Nova Compra Parcelada'}
        </button>
      </div>

      {failed ? (
        <ErrorState what="suas contas fixas" onRetry={fetchData} />
      ) : (
      <>
      <RecurringOverview bills={bills} purchases={purchases} loading={loading} onAddIncome={() => handleOpenCreate('INCOME')} />

      <h2 className="font-display mb-3 text-xl font-bold tracking-tight">Gerenciar</h2>
      <div className="flex gap-2 mb-4 border-b border-border">
        <button
          onClick={() => setActiveTab('recurring')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${
            activeTab === 'recurring'
              ? 'border-primary text-primary'
              : 'border-transparent text-foreground hover:text-foreground/80'
          }`}
        >
          Recorrentes
        </button>
        <button
          onClick={() => setActiveTab('installments')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${
            activeTab === 'installments'
              ? 'border-primary text-primary'
              : 'border-transparent text-foreground hover:text-foreground/80'
          }`}
        >
          Parceladas
        </button>
      </div>

      <div className="rounded-[1.75rem] bg-foreground/[0.03] overflow-hidden">
        {loading ? (
          <SkeletonRows rows={4} label="Carregando contas fixas" className="p-4" />
        ) : activeTab === 'recurring' ? (
          bills.length === 0 ? (
            <div className="p-8 text-center text-foreground">
              Nenhuma conta fixa cadastrada ainda. Que tal começar com o aluguel ou a internet?
            </div>
          ) : (
            <>
            <ul className="divide-y divide-border md:hidden">
              {bills.map((b) => (
                <li key={b.id} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {b.description}
                        {b.type === 'INCOME' && <span className="ml-2 rounded-md bg-success/10 px-1.5 py-0.5 text-xs font-bold uppercase text-success">receita</span>}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        dia {b.dueDay} · {b.account?.name || 'Escolher ao pagar'}
                      </p>
                    </div>
                    <p className="font-num shrink-0 text-base font-bold">
                      {b.defaultAmount != null ? formatCurrency(Number(b.defaultAmount)) : 'variável'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${b.isActive ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'}`}>
                        {b.isActive ? 'Ativa' : 'Pausada'}
                      </span>
                      {b.category && (
                        <span
                          className="rounded-md px-2 py-0.5 text-xs font-semibold"
                          style={{ backgroundColor: `${b.category.color}20`, color: b.category.color }}
                        >
                          {b.category.name}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-3">
                      <button onClick={() => handleEdit(b)} className="py-1 text-sm font-semibold text-primary">Editar</button>
                      <button onClick={() => handleTogglePause(b)} className="py-1 text-sm font-semibold text-warning">{b.isActive ? 'Pausar' : 'Reativar'}</button>
                      <button onClick={() => handleDelete(b)} className="py-1 text-sm font-semibold text-danger">Excluir</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block"><table className="min-w-[640px] w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/60">
                  <th className="p-4 font-semibold">Descrição</th>
                  <th className="p-4 font-semibold">Conta padrão</th>
                  <th className="p-4 font-semibold">Vencimento</th>
                  <th className="p-4 font-semibold text-right">Valor padrão</th>
                  <th className="p-4 font-semibold text-center">Status</th>
                  <th className="p-4 font-semibold text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id} className="border-b border-border hover:bg-muted/60 group">
                    <td className="p-4 font-medium">
                      {b.description}
                      {b.type === 'INCOME' && <span className="ml-2 rounded-md bg-success/10 px-1.5 py-0.5 text-xs font-bold uppercase text-success">receita</span>}
                      {b.category && (
                        <span
                          className="ml-2 inline-flex items-center text-xs font-normal px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: `${b.category.color}20`, color: b.category.color }}
                        >
                          {b.category.name}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-foreground text-sm">
                      {b.account?.name || 'Escolher ao pagar'}
                    </td>
                    <td className="p-4 text-foreground text-sm">dia {b.dueDay}</td>
                    <td className="p-4 text-right text-sm">
                      {b.defaultAmount != null ? formatCurrency(Number(b.defaultAmount)) : 'variável'}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`text-xs font-bold px-2 py-1 rounded ${
                        b.isActive
                          ? 'bg-success/10 text-success'
                          : 'bg-muted text-foreground'
                      }`}>
                        {b.isActive ? 'Ativa' : 'Pausada'}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center gap-3 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleEdit(b)} className="text-primary hover:text-primary text-sm font-medium">
                          Editar
                        </button>
                        <button onClick={() => handleTogglePause(b)} className="text-amber-500 hover:text-amber-700 text-sm font-medium">
                          {b.isActive ? 'Pausar' : 'Reativar'}
                        </button>
                        <button onClick={() => handleDelete(b)} className="text-danger hover:text-danger text-sm font-medium">
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            </>
          )
        ) : purchases.length === 0 ? (
          <div className="p-8 text-center text-foreground">
            Nenhuma compra parcelada cadastrada ainda. Que tal lançar o financiamento do carro ou de um boleto?
          </div>
        ) : (
          <>
          <ul className="divide-y divide-border md:hidden">
            {purchases.map((p) => (
              <li key={p.installmentGroupId} className="flex flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{p.description}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {p.paidCount}/{p.totalCount} pagas · {p.nextDueDate ? `próx. ${formatDate(p.nextDueDate)}` : 'sem próximo vencimento'}
                    </p>
                  </div>
                  <p className="font-num shrink-0 text-base font-bold">{formatCurrency(p.installmentAmount)}</p>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-1.5 rounded-full bg-primary"
                    style={{ width: `${Math.min(100, (p.paidCount / Math.max(1, p.totalCount)) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {p.remainingCount === 0 && (
                      <span className="rounded-md bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">Quitado</span>
                    )}
                    {p.category && (
                      <span
                        className="rounded-md px-2 py-0.5 text-xs font-semibold"
                        style={{ backgroundColor: `${p.category.color}20`, color: p.category.color }}
                      >
                        {p.category.name}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-4">
                    <button onClick={() => handleEditPurchase(p)} className="py-1 text-sm font-semibold text-primary">Editar</button>
                    <button onClick={() => handleDeletePurchase(p)} className="py-1 text-sm font-semibold text-danger">Excluir</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block"><table className="min-w-[640px] w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/60">
                <th className="p-4 font-semibold">Descrição</th>
                <th className="p-4 font-semibold">Conta padrão</th>
                <th className="p-4 font-semibold">Progresso</th>
                <th className="p-4 font-semibold">Próximo vencimento</th>
                <th className="p-4 font-semibold text-right">Valor da parcela</th>
                <th className="p-4 font-semibold text-center">Ações</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.installmentGroupId} className="border-b border-border hover:bg-muted/60 group">
                  <td className="p-4 font-medium">
                    {p.description}
                    {p.category && (
                      <span
                        className="ml-2 inline-flex items-center text-xs font-normal px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: `${p.category.color}20`, color: p.category.color }}
                      >
                        {p.category.name}
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-foreground text-sm">
                    {p.account?.name || 'Escolher ao pagar'}
                  </td>
                  <td className="p-4 text-foreground text-sm">
                    {p.paidCount}/{p.totalCount} pagas
                    {p.remainingCount === 0 && (
                      <span className="ml-2 text-xs font-bold text-success">Quitado</span>
                    )}
                  </td>
                  <td className="p-4 text-foreground text-sm">
                    {p.nextDueDate ? formatDate(p.nextDueDate) : '—'}
                  </td>
                  <td className="p-4 text-right text-sm">
                    {formatCurrency(p.installmentAmount)}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex justify-center gap-3 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEditPurchase(p)} className="text-primary hover:text-primary text-sm font-medium">
                        Editar
                      </button>
                      <button onClick={() => handleDeletePurchase(p)} className="text-danger hover:text-danger text-sm font-medium">
                        Excluir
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
      </>
      )}

      {isModalOpen && (
        <Modal onClose={() => setIsModalOpen(false)} className="max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl font-bold tracking-tight">
                {editingId ? 'Editar recorrente' : 'Nova recorrente'}
              </h2>
              <ModalCloseButton />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                {([['EXPENSE', 'Despesa (a pagar)'], ['INCOME', 'Receita (a receber)']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={billType === value}
                    onClick={() => setBillType(value)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition active:scale-[0.98] ${
                      billType === value ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="recurring-bills-f1" className="block text-sm font-medium mb-1">Descrição</label>
                <input id="recurring-bills-f1"
                  type="text" required placeholder={billType === 'INCOME' ? 'Ex: Salário, Aluguel recebido, Pensão...' : 'Ex: Aluguel, TIM, Internet, Energia...'}
                  value={description} onChange={(e) => handleDescriptionChange(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Categoria
                  {categoryAutoSuggested && categoryId && (
                    <span className="ml-1 text-xs font-normal text-primary">· sugerida</span>
                  )}
                </label>
                <select
                  value={categoryId} onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Sem categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Conta padrão <span className="text-xs font-normal text-foreground">(opcional)</span>
                </label>
                <select
                  value={accountId} onChange={(e) => setAccountId(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Escolher na hora de pagar</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Valor padrão <span className="text-xs font-normal text-foreground">(opcional)</span>
                  </label>
                  <input
                    type="number" step="0.01" placeholder="Ex: 89,90"
                    value={defaultAmount} onChange={(e) => setDefaultAmount(e.target.value)}
                    className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  <p className="text-xs text-foreground mt-1">
                    Vazio = repete o valor do último pagamento
                  </p>
                </div>
                <div>
                  <label htmlFor="recurring-bills-f2" className="block text-sm font-medium mb-1">Dia do vencimento</label>
                  <input id="recurring-bills-f2"
                    type="number" min="1" max="31" required
                    value={dueDay} onChange={(e) => setDueDay(e.target.value)}
                    className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">Cancelar</button>
                <button type="submit" disabled={isSubmitting} className="px-5 py-2 rounded-md text-sm font-semibold text-primary-foreground shadow bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen">
                  {isSubmitting ? 'Salvando...' : 'Confirmar'}
                </button>
              </div>
            </form>
        </Modal>
      )}

      {isInstallmentModalOpen && (
        <Modal onClose={() => setIsInstallmentModalOpen(false)} className="max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl font-bold tracking-tight">
                {editingGroupId ? 'Editar Compra Parcelada' : 'Nova Compra Parcelada'}
              </h2>
              <ModalCloseButton />
            </div>

            <form onSubmit={handleSubmitInstallment} className="space-y-4">
              <div>
                <label htmlFor="recurring-bills-f3" className="block text-sm font-medium mb-1">Descrição</label>
                <input id="recurring-bills-f3"
                  type="text" required placeholder="Ex: Financiamento do carro, Boleto do sofá..."
                  value={instDescription} onChange={(e) => setInstDescription(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label htmlFor="recurring-bills-f4" className="block text-sm font-medium mb-1">Categoria</label>
                <select id="recurring-bills-f4"
                  value={instCategoryId} onChange={(e) => setInstCategoryId(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Sem categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Conta padrão <span className="text-xs font-normal text-foreground">(opcional)</span>
                </label>
                <select
                  value={instAccountId} onChange={(e) => setInstAccountId(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Escolher na hora de pagar</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end -mb-1">
                <button
                  type="button"
                  onClick={() => setInstValueMode(instValueMode === 'total' ? 'installment' : 'total')}
                  className="text-xs font-medium text-primary hover:text-primary"
                >
                  {instValueMode === 'total' ? 'Lançar pelo valor da parcela' : 'Lançar pelo valor total da compra'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {instValueMode === 'total' ? (
                  <div>
                    <label htmlFor="recurring-bills-f5" className="block text-sm font-medium mb-1">Valor total da compra</label>
                    <input id="recurring-bills-f5"
                      type="number" step="0.01" required placeholder="Ex: 51000,00"
                      value={instTotalAmount} onChange={(e) => setInstTotalAmount(e.target.value)}
                      className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="recurring-bills-f6" className="block text-sm font-medium mb-1">Valor da parcela</label>
                    <input id="recurring-bills-f6"
                      type="number" step="0.01" required placeholder="Ex: 850,00"
                      value={instAmount} onChange={(e) => setInstAmount(e.target.value)}
                      className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="recurring-bills-f7" className="block text-sm font-medium mb-1">Total de parcelas</label>
                  <input id="recurring-bills-f7"
                    type="number" min="1" required placeholder="Ex: 60"
                    value={instTotalCount} onChange={(e) => setInstTotalCount(e.target.value)}
                    className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  {instValueMode === 'total' && (
                    <p className="text-xs text-foreground mt-1">
                      {computedInstallmentAmount != null
                        ? `= ${formatCurrency(computedInstallmentAmount)}/parcela`
                        : ' '}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Parcela inicial
                  </label>
                  <input
                    type="number" min="1" required
                    value={instStartNumber} onChange={(e) => setInstStartNumber(e.target.value)}
                    className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  <p className="text-xs text-foreground mt-1">
                    {editingGroupId
                      ? 'É a próxima em aberto. As que você já pagou não mudam.'
                      : 'Já está pagando? Coloque o nº da parcela atual (ex: 5)'}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Vencimento da parcela inicial
                  </label>
                  <input
                    type="date" required
                    value={instFirstDueDate} onChange={(e) => setInstFirstDueDate(e.target.value)}
                    className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">Cancelar</button>
                <button type="submit" disabled={isSubmittingInstallment} className="px-5 py-2 rounded-md text-sm font-semibold text-primary-foreground shadow bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen">
                  {isSubmittingInstallment ? 'Salvando...' : 'Confirmar'}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
