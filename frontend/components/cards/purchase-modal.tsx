'use client';


import { notifyError } from '@/utils/error-message';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/services/api';
import { todayLocalISO } from '@/utils/date';
import { formatCurrency } from '@/utils/currency';
import { Modal, ModalCloseButton } from '@/components/ui/modal';

interface Card {
  id: string;
  name: string;
  limitAmount: number | string;
  usedLimit: number | string;
  color?: string;
}

interface CategoryOption {
  id: string;
  name: string;
}

interface EditingPurchase {
  installmentGroupId: string;
  description: string;
  totalAmount: number;
  installmentsCount: number;
  purchaseDate: string;
  categoryId?: string | null;
  /** Parte já paga: não muda na edição e já foi devolvida ao limite. */
  paidAmount?: number;
  paidCount?: number;
}

interface PurchaseModalProps {
  card: Card;
  onClose: () => void;
  onSuccess: () => void;
  editingPurchase?: EditingPurchase | null;
}

export function PurchaseModal({ card, onClose, onSuccess, editingPurchase }: PurchaseModalProps) {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [description, setDescription] = useState(editingPurchase?.description ?? '');
  const [amountMode, setAmountMode] = useState<'total' | 'installment'>('total');
  const [amountValue, setAmountValue] = useState(editingPurchase?.totalAmount.toString() ?? '');
  const [installmentsCount, setInstallmentsCount] = useState(editingPurchase?.installmentsCount.toString() ?? '1');
  const [purchaseDate, setPurchaseDate] = useState(editingPurchase?.purchaseDate ?? todayLocalISO());
  const [categoryId, setCategoryId] = useState(editingPurchase?.categoryId ?? '');
  const [categoryAutoSuggested, setCategoryAutoSuggested] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const suggestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api.get('/categories').then((res) => {
      const raw = res.data;
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
      setCategories(list);
    }).catch(() => setCategories([]));
  }, []);

  const handleDescriptionChange = (value: string) => {
    setDescription(value);
    if (suggestTimeoutRef.current) clearTimeout(suggestTimeoutRef.current);
    if (editingPurchase || value.trim().length < 3) return;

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

  // Ao editar, a parte em aberto da própria compra volta a contar como disponível (ela já está
  // dentro do limite usado; a parte paga já foi liberada) — mesma conta do backend. Sem isso, editar qualquer compra grande
  // mostrava "acima do limite" mesmo sem aumentar o valor.
  const paidAmount = editingPurchase?.paidAmount ?? 0;
  const paidCount = editingPurchase?.paidCount ?? 0;
  const availableLimit = Number(card.limitAmount) - Number(card.usedLimit) + (editingPurchase ? editingPurchase.totalAmount - paidAmount : 0);
  const parsedAmount = parseFloat(amountValue || '0');
  const parsedCount = parseInt(installmentsCount || '1', 10);
  const parsedTotal = amountMode === 'installment' ? parsedAmount * parsedCount : parsedAmount;
  // O que ainda vai cair nas faturas: o total menos o que já foi pago.
  const remainingAmount = parsedTotal - paidAmount;
  const remainingCount = parsedCount - paidCount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        description,
        totalAmount: parsedTotal,
        installmentsCount: parsedCount,
        purchaseDate,
        categoryId: categoryId || undefined,
      };

      if (editingPurchase) {
        await api.patch(`/cards/purchases/${editingPurchase.installmentGroupId}`, payload);
      } else {
        await api.post(`/cards/${card.id}/purchases`, payload);
      }
      onSuccess();
    } catch (err: any) {
      notifyError(err, 'salvar a compra');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} className="max-w-md p-6">
        <div className="flex justify-between items-center mb-1">
          <h2 className="font-display text-xl font-bold tracking-tight">{editingPurchase ? 'Editar compra' : 'Lançar compra'}</h2>
          <ModalCloseButton />
        </div>
        <p className="text-sm text-foreground mb-5">
          No cartão <strong>{card.name}</strong> · Disponível: {formatCurrency(availableLimit)}
          {paidCount > 0 && (
            <span className="mt-1 block text-xs text-muted-foreground">
              {paidCount === 1 ? 'A parcela já paga não muda.' : `As ${paidCount} parcelas já pagas não mudam.`} O valor novo é dividido entre as que faltam.
            </span>
          )}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="purchase-modal-f1" className="block text-sm font-medium mb-1">Descrição</label>
            <input id="purchase-modal-f1"
              type="text" required placeholder="Ex: Notebook novo"
              value={description} onChange={(e) => handleDescriptionChange(e.target.value)}
              className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium">
                {amountMode === 'total' ? 'Valor total da compra (R$)' : 'Valor de cada parcela (R$)'}
              </label>
              <div className="flex gap-1 p-0.5 bg-muted rounded-md">
                <button
                  type="button"
                  onClick={() => setAmountMode('total')}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition ${amountMode === 'total' ? 'bg-card shadow text-foreground' : 'text-foreground'}`}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => setAmountMode('installment')}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition ${amountMode === 'installment' ? 'bg-card shadow text-foreground' : 'text-foreground'}`}
                >
                  Por parcela
                </button>
              </div>
            </div>
            <input
              type="number" step="0.01" required placeholder={amountMode === 'installment' ? 'Ex: 10,00' : undefined}
              value={amountValue} onChange={(e) => setAmountValue(e.target.value)}
              className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            {amountMode === 'installment' && parsedCount > 0 && parsedAmount > 0 && (
              <p className="text-xs text-foreground mt-1">
                Total da compra: {formatCurrency(parsedTotal)} ({parsedCount}x de {formatCurrency(parsedAmount)})
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="purchase-modal-f2" className="block text-sm font-medium mb-1">Nº de parcelas</label>
              <input id="purchase-modal-f2"
                type="number" min="1" max="48" required
                value={installmentsCount} onChange={(e) => setInstallmentsCount(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label htmlFor="purchase-modal-f3" className="block text-sm font-medium mb-1">Data da compra</label>
              <input id="purchase-modal-f3"
                type="date" required
                value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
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

          {remainingAmount > 0 && remainingCount > 0 && (
            <div className="bg-primary/10 rounded-lg p-3 text-sm text-primary">
              {paidCount > 0 && 'Faltam '}{remainingCount}x de <strong>{formatCurrency(remainingAmount / remainingCount)}</strong>
              {remainingAmount > availableLimit && (
                <p className="text-danger mt-1 font-medium">
                  Esse valor passa do limite disponível do cartão.
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3">
            <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">
              Cancelar
            </button>
            <button
              type="submit" disabled={isSubmitting}
              className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
            >
              {isSubmitting ? 'Salvando...' : editingPurchase ? 'Salvar alterações' : 'Lançar compra'}
            </button>
          </div>
        </form>
    </Modal>
  );
}