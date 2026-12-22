'use client';


import { notifyError } from '@/utils/error-message';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';
import { Modal, ModalCloseButton } from '@/components/ui/modal';

interface Card {
  id: string;
  name: string;
}

interface CategoryOption {
  id: string;
  name: string;
}

interface EditingRecurring {
  id: string;
  description: string;
  amount: number;
  chargeDay: number;
  categoryId?: string | null;
}

interface RecurringPurchaseModalProps {
  card: Card;
  onClose: () => void;
  onSuccess: () => void;
  editingRecurring?: EditingRecurring | null;
}

export function RecurringPurchaseModal({ card, onClose, onSuccess, editingRecurring }: RecurringPurchaseModalProps) {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [description, setDescription] = useState(editingRecurring?.description ?? '');
  const [amount, setAmount] = useState(editingRecurring?.amount.toString() ?? '');
  const [chargeDay, setChargeDay] = useState(editingRecurring?.chargeDay.toString() ?? new Date().getDate().toString());
  const [categoryId, setCategoryId] = useState(editingRecurring?.categoryId ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    api.get('/categories').then((res) => {
      const raw = res.data;
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
      setCategories(list);
    }).catch(() => setCategories([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        description,
        amount: parseFloat(amount || '0'),
        chargeDay: parseInt(chargeDay, 10),
        // null na edição tira a categoria; sem o campo, a antiga ficaria.
        categoryId: categoryId || (editingRecurring ? null : undefined),
      };

      if (editingRecurring) {
        await api.patch(`/cards/recurring-purchases/${editingRecurring.id}`, payload);
      } else {
        await api.post(`/cards/${card.id}/recurring-purchases`, payload);
      }
      onSuccess();
    } catch (err: any) {
      notifyError(err, 'salvar a compra recorrente');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} className="max-w-md p-6">
        <div className="flex justify-between items-center mb-1">
          <h2 className="font-display text-xl font-bold tracking-tight">
            {editingRecurring ? 'Editar assinatura' : 'Lançar compra recorrente'}
          </h2>
          <ModalCloseButton />
        </div>
        <p className="text-sm text-foreground mb-5">
          No cartão <strong>{card.name}</strong> · mesmo valor todo mês, sem data final. Ex: Apple, streaming, mensalidade.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="recurring-purchase-modal-f1" className="block text-sm font-medium mb-1">Descrição</label>
            <input id="recurring-purchase-modal-f1"
              type="text" required placeholder="Ex: Apple One"
              value={description} onChange={(e) => setDescription(e.target.value)}
              className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="recurring-purchase-modal-f2" className="block text-sm font-medium mb-1">Valor mensal (R$)</label>
              <input id="recurring-purchase-modal-f2"
                type="number" step="0.01" required
                value={amount} onChange={(e) => setAmount(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label htmlFor="recurring-purchase-modal-f3" className="block text-sm font-medium mb-1">Dia da cobrança</label>
              <input id="recurring-purchase-modal-f3"
                type="number" min="1" max="31" required
                value={chargeDay} onChange={(e) => setChargeDay(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div>
            <label htmlFor="recurring-purchase-modal-f4" className="block text-sm font-medium mb-1">Categoria</label>
            <select id="recurring-purchase-modal-f4"
              value={categoryId ?? ''} onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Sem categoria</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">
              Cancelar
            </button>
            <button
              type="submit" disabled={isSubmitting}
              className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
            >
              {isSubmitting ? 'Salvando...' : editingRecurring ? 'Salvar alterações' : 'Lançar recorrente'}
            </button>
          </div>
        </form>
    </Modal>
  );
}
