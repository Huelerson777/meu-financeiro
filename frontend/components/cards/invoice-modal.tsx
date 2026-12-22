'use client';

import { notifyAlert, confirmDialog } from '@/utils/notify';
import { notifyError } from '@/utils/error-message';
import { SkeletonRows } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { Pencil, Trash2, MinusCircle, Repeat, Check, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import { Modal, ModalCloseButton } from '@/components/ui/modal';
import { api } from '@/services/api';
import { formatCurrency } from '@/utils/currency';
import { PurchaseModal } from './purchase-modal';
import { RecurringPurchaseModal } from './recurring-purchase-modal';
import { PaymentModal } from './payment-modal';
import { CreditModal } from './credit-modal';
import { parseDay } from '@/utils/date';
import { ErrorState } from '@/components/ui/error-state';

interface InvoiceItem {
  id: string;
  description: string;
  amount: number;
  date: string;
  purchaseDate: string | null;
  createdAt: string;
  category?: { name: string; color: string } | null;
  categoryId?: string | null;
  installmentGroupId: string | null;
  installmentId: string | null;
  paid: boolean;
  paidAt?: string | null;
  paidFromAccountName?: string | null;
  isCredit: boolean;
  cardRecurringPurchaseId: string | null;
}

interface Invoice {
  month: string; // "2026-08"
  total: number;
  openTotal: number;
  items: InvoiceItem[];
}

interface Card {
  id: string;
  name: string;
  color?: string;
  paymentAccountId?: string | null;
}

interface InvoiceModalProps {
  card: Card;
  onClose: () => void;
  onRefresh?: () => void;
}

const MONTH_LABELS: Record<string, string> = {
  '01': 'Janeiro', '02': 'Fevereiro', '03': 'Março', '04': 'Abril',
  '05': 'Maio', '06': 'Junho', '07': 'Julho', '08': 'Agosto',
  '09': 'Setembro', '10': 'Outubro', '11': 'Novembro', '12': 'Dezembro',
};

function formatMonth(key: string) {
  const [year, month] = key.split('-');
  return `${MONTH_LABELS[month] ?? month} de ${year}`;
}

// "2026-07" → "Julho/26": versão curta pra lista de faturas caber no
// celular/tablet sem cortar o valor.
/** "Dez/26": curto para o valor da fatura caber inteiro ao lado, no celular. */
function formatMonthShort(key: string) {
  const [year, month] = key.split('-');
  return `${(MONTH_LABELS[month] ?? month).slice(0, 3)}/${year.slice(-2)}`;
}

// Extrai "5/12 - Seguro carro" a partir de "Seguro carro (5/12)"
function parseInstallmentLabel(description: string) {
  const match = description.match(/^(.*)\s\((\d+)\/(\d+)\)$/);
  if (!match) return { installmentLabel: null, name: description };
  const [, name, current, total] = match;
  return { installmentLabel: `${current}/${total}`, name };
}

// Lê o "YYYY-MM-DD" direto da string ISO que o backend manda, sem passar por
// um Date — new Date(str).getDate() interpreta a string em UTC e depois lê os
// campos no fuso local do navegador, o que troca o dia pra trás em fusos
// negativos (ex: Brasil) exatamente como o parseDateOnly do backend evita.
function formatDay(dateStr: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (match) {
    const [, , month, day] = match;
    return `${day}/${month}`;
  }
  const d = new Date(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Agrupa os itens (já ordenados pelo backend) em blocos consecutivos do mesmo dia de
// compra. Usa purchaseDate (dia em que a compra de fato aconteceu) em vez de "date"
// (data de vencimento da parcela, sempre o mesmo dia do mês pra toda a fatura).
// Compras lançadas antes desse campo existir não têm purchaseDate — cai pra
// createdAt (dia do lançamento) como aproximação. Créditos/estornos não têm
// purchaseDate (não são parcela) — usam o próprio "date", que pra eles já é a
// data real informada.
function groupItemsByDay(items: InvoiceItem[]) {
  const groups: { day: string; items: InvoiceItem[] }[] = [];
  for (const item of items) {
    const day = formatDay(item.purchaseDate ?? (item.isCredit ? item.date : item.createdAt));
    const last = groups[groups.length - 1];
    if (last && last.day === day) {
      last.items.push(item);
    } else {
      groups.push({ day, items: [item] });
    }
  }
  return groups;
}

export function InvoiceModal({ card, onClose, onRefresh }: InvoiceModalProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const fetchInvoices = () => {
    setLoading(true);
    api.get(`/cards/${card.id}/invoices`)
      .then((res) => {
        const raw = res.data;
        const list: Invoice[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setInvoices(list);
        // Pagar, editar ou excluir muda o limite usado mostrado na lista de cartões.
        onRefresh?.();
        setLoaded(true);
        const now = new Date();
        const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        // Prioriza a fatura em aberto mais próxima (a que o usuário ainda
        // precisa pagar) — se a fatura do mês corrente já foi quitada, abre
        // direto a próxima em vez de mostrar uma fatura já paga.
        const nextOpenInvoice = list.find((inv) => inv.openTotal > 0);
        const fallback = list.find((inv) => inv.month === currentKey) ?? list[0];
        setSelectedMonth((prev) => prev ?? (nextOpenInvoice ?? fallback)?.month ?? null);
      })
      .catch((err) => {
        // Com a fatura na tela, ela fica; só avisa que não atualizou.
        if (loaded) notifyError(err, 'atualizar a fatura');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    // Gera (de forma idempotente) a cobrança do mês corrente de cada compra
    // recorrente ativa antes de mostrar a fatura, assim como recurring-bills
    // faz no Dashboard.
    api.post('/cards/recurring-purchases/sync').catch(() => {}).finally(fetchInvoices);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  const handleDelete = async (item: InvoiceItem) => {
    if (item.isCredit) {
      if (!(await confirmDialog(`Excluir o crédito "${item.description}"?`))) return;
      try {
        await api.delete(`/cards/credits/${item.id}`);
        fetchInvoices();
      } catch (err: any) {
        notifyError(err, 'excluir o crédito');
      }
      return;
    }

    if (item.cardRecurringPurchaseId) {
      if (!(await confirmDialog(`Cancelar a assinatura "${item.description}"? As cobranças já geradas continuam, só não gera mais nos próximos meses.`))) return;
      try {
        await api.delete(`/cards/recurring-purchases/${item.cardRecurringPurchaseId}`);
        fetchInvoices();
      } catch (err: any) {
        notifyError(err, 'cancelar a assinatura');
      }
      return;
    }

    const { name } = parseInstallmentLabel(item.description);
    if (!(await confirmDialog(`Excluir TODAS as parcelas de "${name}"? Essa ação não pode ser desfeita.`))) return;
    try {
      await api.delete(`/cards/purchases/${item.installmentGroupId ?? item.id}`);
      fetchInvoices();
    } catch (err: any) {
      notifyError(err, 'excluir a compra');
    }
  };

  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [payingSelection, setPayingSelection] = useState(false);

  const toggleSelected = (installmentId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(installmentId)) next.delete(installmentId);
      else next.add(installmentId);
      return next;
    });
  };

  const handleSelectMonth = (month: string) => {
    setSelectedMonth(month);
    setSelectedIds(new Set());
  };

  // Clique no botão redondo: parcela paga desfaz o pagamento; parcela em
  // aberto entra/sai da seleção pra pagar (via barra de pagamento em lote,
  // que funciona tanto para 1 quanto para várias parcelas de uma vez).
  const handleCircleClick = async (item: InvoiceItem) => {
    if (!item.installmentId) return;

    if (!item.paid) {
      toggleSelected(item.installmentId);
      return;
    }

    // Desfazer pagamento: devolve o valor pra conta de onde saiu
    if (!(await confirmDialog('Desfazer o pagamento desta parcela? O valor volta para a conta de origem.'))) return;
    try {
      await api.patch(`/cards/installments/${item.installmentId}/unpay`);
      fetchInvoices();
    } catch (err: any) {
      notifyError(err, 'desfazer o pagamento');
    }
  };

  const [purchaseToEdit, setPurchaseToEdit] = useState<any>(null);
  const [recurringToEdit, setRecurringToEdit] = useState<any>(null);
  const [showCreditModal, setShowCreditModal] = useState(false);

  const handleEditClick = async (item: InvoiceItem) => {
    if (item.cardRecurringPurchaseId) {
      try {
        const res = await api.get(`/cards/${card.id}/recurring-purchases`);
        const raw = res.data;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        const recurring = list.find((r: any) => r.id === item.cardRecurringPurchaseId);
        if (!recurring) return;
        setRecurringToEdit({
          id: recurring.id,
          description: recurring.description,
          amount: Number(recurring.amount),
          chargeDay: recurring.chargeDay,
          categoryId: recurring.categoryId ?? null,
        });
      } catch (err) {
        notifyError(err, 'abrir a assinatura para edição');
      }
      return;
    }

    // As parcelas da compra já estão todas nas faturas carregadas (o endpoint
    // de faturas devolve o cartão inteiro, todos os meses). Antes isto buscava
    // "as 100 primeiras despesas" do usuário e filtrava pelo grupo: com mais de
    // 100 despesas, parte das parcelas ficava de fora e a edição abria com
    // total e número de parcelas errados — salvar encolhia a compra.
    const group = invoices
      .flatMap((inv) => inv.items)
      .filter((t) => !t.isCredit && (item.installmentGroupId ? t.installmentGroupId === item.installmentGroupId : t.id === item.id));
    if (group.length === 0) {
      notifyAlert('Não encontrei as parcelas desta compra. Recarregue a fatura e tente de novo.');
      return;
    }

    const totalAmount = Math.round(group.reduce((acc, t) => acc + Number(t.amount), 0) * 100) / 100;
    const earliest = group.reduce((a, b) => (new Date(a.date) < new Date(b.date) ? a : b));
    const { name } = parseInstallmentLabel(item.description);

    setPurchaseToEdit({
      installmentGroupId: item.installmentGroupId ?? item.id,
      description: name,
      totalAmount,
      installmentsCount: group.length,
      paidAmount: group.reduce((acc, t) => acc + (t.paid ? Number(t.amount) : 0), 0),
      paidCount: group.filter((t) => t.paid).length,
      // purchaseDate só existe pra compras lançadas depois desse campo existir;
      // pra compras antigas cai pro "date" (vencimento) como aproximação.
      purchaseDate: new Date(earliest.purchaseDate ?? earliest.date).toISOString().split('T')[0],
      categoryId: item.categoryId ?? null,
    });
  };

  const currentIndex = invoices.findIndex((inv) => inv.month === selectedMonth);
  const currentInvoice = currentIndex >= 0 ? invoices[currentIndex] : undefined;
  const prevInvoice = currentIndex > 0 ? invoices[currentIndex - 1] : undefined;
  const nextInvoice = currentIndex >= 0 && currentIndex < invoices.length - 1 ? invoices[currentIndex + 1] : undefined;
  const monthArrowClass =
    'tap-target flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground transition-theme hover:bg-foreground/[0.06] hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-30';
  const openItems = currentInvoice?.items.filter((item) => item.installmentId && !item.paid) ?? [];
  const selectedItems = openItems.filter((item) => selectedIds.has(item.installmentId!));
  const selectedTotal = selectedItems.reduce((acc, item) => acc + item.amount, 0);
  const allOpenSelected = openItems.length > 0 && selectedIds.size === openItems.length;

  const toggleSelectAllOpen = () => {
    setSelectedIds(allOpenSelected ? new Set() : new Set(openItems.map((item) => item.installmentId!)));
  };

  return (
    <>
      <Modal onClose={onClose} className="flex max-w-lg flex-col overflow-hidden">
        <div className="flex-shrink-0 flex justify-between items-center p-6 pb-4 border-b border-border">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: card.color || '#8B5CF6' }} />
            {card.name}
          </h2>
          <ModalCloseButton />
        </div>

        {loading ? (
          <SkeletonRows rows={4} label="Carregando fatura" className="px-1 py-4" />
        ) : !loaded ? (
          <ErrorState what="a fatura" onRetry={fetchInvoices} />
        ) : invoices.length === 0 ? (
          <p className="text-sm text-foreground text-center py-10">
            Nenhuma compra lançada neste cartão ainda.
          </p>
        ) : (
          <>
            {/* Seletor de mês: setas pra ir à fatura anterior/seguinte e uma
                lista pra pular direto pra qualquer uma. Antes era uma faixa
                de abas com rolagem lateral, que no mouse (sem trackpad) não
                tinha como rolar pra ver os meses futuros. */}
            <div className="flex-shrink-0 flex items-center gap-2 px-6 py-3 border-b border-border">
              <button
                type="button"
                onClick={() => prevInvoice && handleSelectMonth(prevInvoice.month)}
                disabled={!prevInvoice}
                aria-label="Fatura anterior"
                className={monthArrowClass}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="relative min-w-0 flex-1">
                <select
                  value={selectedMonth ?? ''}
                  onChange={(e) => handleSelectMonth(e.target.value)}
                  aria-label="Escolher fatura"
                  className="h-10 w-full appearance-none truncate rounded-full border border-input bg-card pl-4 pr-9 text-sm font-semibold text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                >
                  {invoices.map((inv) => (
                    <option key={inv.month} value={inv.month}>
                      {formatMonthShort(inv.month)} · {inv.openTotal <= 0 ? 'quitada ✓' : formatCurrency(inv.openTotal)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </div>
              <button
                type="button"
                onClick={() => nextInvoice && handleSelectMonth(nextInvoice.month)}
                disabled={!nextInvoice}
                aria-label="Próxima fatura"
                className={monthArrowClass}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {currentInvoice && (
                <span
                  className={`hidden sm:inline-flex flex-shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    currentInvoice.openTotal <= 0 ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                  }`}
                >
                  {currentInvoice.openTotal <= 0 && <Check className="h-3.5 w-3.5" />}
                  {currentInvoice.openTotal <= 0 ? 'Quitada' : 'Em aberto'}
                </span>
              )}
            </div>

            {/* Lista de parcelas do mês selecionado */}
            <div className="overflow-y-auto flex-1 p-6 pt-4">
              {openItems.length > 0 && (
                <div className="flex justify-end mb-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllOpen}
                    className="tap-target text-xs font-medium text-primary hover:underline"
                  >
                    {allOpenSelected ? 'Limpar seleção' : 'Selecionar todas em aberto'}
                  </button>
                </div>
              )}
              {currentInvoice?.items.length === 0 ? (
                <p className="text-sm text-foreground text-center py-8">
                  Nenhum lançamento neste mês.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {groupItemsByDay(currentInvoice?.items ?? []).map((group) => (
                    <div key={group.day} className="flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground whitespace-nowrap">
                          {group.day}
                        </span>
                        <div className="flex-1 h-px bg-muted" />
                      </div>
                      {group.items.map((item) => {
                    const { installmentLabel, name } = parseInstallmentLabel(item.description);
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 pb-3 border-b border-border last:border-0 group">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.isCredit ? (
                            <MinusCircle className="flex-shrink-0 w-5 h-5 text-success" />
                          ) : item.installmentId && (
                            <button
                              type="button"
                              onClick={() => handleCircleClick(item)}
                              title={
                                item.paid
                                  ? 'Desfazer pagamento'
                                  : selectedIds.has(item.installmentId)
                                    ? 'Remover da seleção'
                                    : 'Selecionar para pagar'
                              }
                              aria-label={
                                item.paid
                                  ? 'Desfazer pagamento'
                                  : selectedIds.has(item.installmentId)
                                    ? 'Remover da seleção'
                                    : 'Selecionar para pagar'
                              }
                              className={`tap-target flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                                item.paid
                                  ? 'bg-success border-success/30 text-white'
                                  : selectedIds.has(item.installmentId)
                                    ? 'bg-primary border-primary text-primary-foreground'
                                    : 'border-input text-transparent hover:border-primary'
                              }`}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-3 h-3">
                                <path d="M20 6L9 17l-5-5" />
                              </svg>
                            </button>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className={`text-sm font-medium truncate ${item.isCredit ? 'text-success' : item.paid ? 'text-foreground line-through' : 'text-foreground'}`}>
                              {installmentLabel && (
                                <span className="text-primary font-semibold mr-1.5">
                                  {installmentLabel}
                                </span>
                              )}
                              {item.cardRecurringPurchaseId && (
                                <Repeat
                                  className="inline-block w-3 h-3 mr-1 mb-0.5 text-purple-500"
                                  aria-label="Assinatura recorrente"
                                />
                              )}
                              {name}
                            </span>
                            {item.category && (
                              <span
                                className="mt-1 inline-flex w-fit items-center text-xs font-normal px-2 py-0.5 rounded-full"
                                style={{ backgroundColor: `${item.category.color}20`, color: item.category.color }}
                              >
                                {item.category.name}
                              </span>
                            )}
                            {item.paid && item.paidFromAccountName && (
                              <span className="mt-1 text-xs text-foreground">
                                Pago com {item.paidFromAccountName}
                                {item.paidAt && ` em ${parseDay(item.paidAt).toLocaleDateString('pt-BR')}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className={`text-sm font-semibold whitespace-nowrap ${item.isCredit ? 'text-success' : item.paid ? 'text-foreground line-through' : 'text-foreground'}`}>
                            {formatCurrency(item.amount)}
                          </span>
                          <div className="-mr-2 flex gap-1 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            {!item.isCredit && (
                              <button
                                onClick={() => handleEditClick(item)}
                                title={item.cardRecurringPurchaseId ? 'Editar assinatura' : 'Editar todas as parcelas desta compra'}
                                aria-label={item.cardRecurringPurchaseId ? 'Editar assinatura' : 'Editar todas as parcelas desta compra'}
                                className="tap-target -my-2 flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-foreground/[0.06] hover:text-primary"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => handleDelete(item)}
                              title={
                                item.isCredit
                                  ? 'Excluir este crédito'
                                  : item.cardRecurringPurchaseId
                                    ? 'Cancelar assinatura'
                                    : 'Excluir todas as parcelas desta compra'
                              }
                              aria-label={item.isCredit ? 'Excluir este crédito' : item.cardRecurringPurchaseId ? 'Cancelar assinatura' : 'Excluir todas as parcelas desta compra'}
                              className="tap-target -my-2 flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-foreground/[0.06] hover:text-danger"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Barra de ação para pagamento em lote */}
            {selectedIds.size > 0 && (
              <div className="flex-shrink-0 flex items-center justify-between gap-3 px-6 py-3 border-t border-border bg-primary/10">
                <span className="text-sm text-foreground/80">
                  {selectedItems.length} selecionada{selectedItems.length > 1 ? 's' : ''} · {formatCurrency(selectedTotal)}
                </span>
                <button
                  onClick={() => setPayingSelection(true)}
                  className="bg-success hover:brightness-110 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
                >
                  {selectedItems.length > 1 ? 'Pagar selecionadas' : 'Pagar selecionada'}
                </button>
              </div>
            )}

            {/* Total da fatura do mês */}
            <div className="flex-shrink-0 flex flex-col gap-3 p-6 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setShowCreditModal(true)}
                disabled={!selectedMonth}
                className="tap-target self-start text-xs font-medium text-success hover:underline disabled:opacity-50"
              >
                + Lançar crédito / estorno nesta fatura
              </button>
              <div className="flex justify-between items-center">
                <span className="text-sm text-foreground">
                  Total da fatura {currentInvoice ? formatMonth(currentInvoice.month) : ''}
                </span>
                <span className="text-lg font-bold text-foreground">
                  {formatCurrency(currentInvoice?.total ?? 0)}
                </span>
              </div>
              {currentInvoice && currentInvoice.openTotal > 0 && (
                <button
                  onClick={() => setPayingInvoice(currentInvoice)}
                  className="w-full bg-success hover:brightness-110 text-white text-sm font-medium py-2.5 rounded-lg transition"
                >
                  Pagar fatura total em aberto ({formatCurrency(currentInvoice.openTotal)})
                </button>
              )}
            </div>
          </>
        )}
      </Modal>

      {showCreditModal && selectedMonth && (
        <CreditModal
          card={card}
          defaultDate={`${selectedMonth}-01`}
          onClose={() => setShowCreditModal(false)}
          onSuccess={() => {
            setShowCreditModal(false);
            fetchInvoices();
          }}
        />
      )}

      {purchaseToEdit && (
        <PurchaseModal
          card={card as any}
          editingPurchase={purchaseToEdit}
          onClose={() => setPurchaseToEdit(null)}
          onSuccess={() => {
            setPurchaseToEdit(null);
            fetchInvoices();
          }}
        />
      )}

      {recurringToEdit && (
        <RecurringPurchaseModal
          card={card}
          editingRecurring={recurringToEdit}
          onClose={() => setRecurringToEdit(null)}
          onSuccess={() => {
            setRecurringToEdit(null);
            fetchInvoices();
          }}
        />
      )}

      {payingInvoice && (
        <PaymentModal
          title="Pagar fatura total"
          description={`${card.name} · ${formatMonth(payingInvoice.month)}`}
          amount={payingInvoice.openTotal}
          defaultAccountId={card.paymentAccountId}
          onClose={() => setPayingInvoice(null)}
          onSuccess={() => {
            setPayingInvoice(null);
            fetchInvoices();
          }}
          onConfirm={(accountId, date) =>
            api.post(`/cards/${card.id}/invoices/pay`, { accountId, date, month: payingInvoice.month }).then(() => {})
          }
        />
      )}

      {payingSelection && (
        <PaymentModal
          title={selectedItems.length > 1 ? 'Pagar selecionadas' : 'Pagar selecionada'}
          description={`${selectedItems.length} lançamento${selectedItems.length > 1 ? 's' : ''} selecionado${selectedItems.length > 1 ? 's' : ''}`}
          amount={selectedTotal}
          defaultAccountId={card.paymentAccountId}
          onClose={() => setPayingSelection(false)}
          onSuccess={() => {
            setPayingSelection(false);
            setSelectedIds(new Set());
            fetchInvoices();
          }}
          onConfirm={(accountId, date) =>
            api.patch('/cards/installments/pay-batch', {
              installmentIds: selectedItems.map((item) => item.installmentId!),
              accountId,
              date,
            }).then(() => {})
          }
        />
      )}
    </>
  );
}