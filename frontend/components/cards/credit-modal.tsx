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

interface CreditModalProps {
  card: Card;
  defaultDate: string; // YYYY-MM-DD dentro do mês da fatura selecionada
  onClose: () => void;
  onSuccess: () => void;
}

export function CreditModal({ card, defaultDate, onClose, onSuccess }: CreditModalProps) {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [categoryId, setCategoryId] = useState('');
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
      await api.post(`/cards/${card.id}/credits`, {
        description,
        amount: parseFloat(amount || '0'),
        date,
        categoryId: categoryId || undefined,
      });
      onSuccess();
    } catch (err: any) {
      notifyError(err, 'lançar o crédito');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} className="max-w-md p-6">
        <div className="flex justify-between items-center mb-1">
          <h2 className="font-display text-xl font-bold tracking-tight">Lançar crédito / estorno</h2>
          <ModalCloseButton />
        </div>
        <p className="text-sm text-foreground mb-5">
          No cartão <strong>{card.name}</strong> · o valor é descontado da fatura em que a data cair, respeitando o fechamento do cartão.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="credit-modal-f1" className="block text-sm font-medium mb-1">Descrição</label>
            <input id="credit-modal-f1"
              type="text" required placeholder="Ex: Estorno - compra cancelada"
              value={description} onChange={(e) => setDescription(e.target.value)}
              className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="credit-modal-f2" className="block text-sm font-medium mb-1">Valor do crédito (R$)</label>
              <input id="credit-modal-f2"
                type="number" step="0.01" min="0.01" required
                value={amount} onChange={(e) => setAmount(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label htmlFor="credit-modal-f3" className="block text-sm font-medium mb-1">Data</label>
              <input id="credit-modal-f3"
                type="date" required
                value={date} onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div>
            <label htmlFor="credit-modal-f4" className="block text-sm font-medium mb-1">Categoria</label>
            <select id="credit-modal-f4"
              value={categoryId} onChange={(e) => setCategoryId(e.target.value)}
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
              className="bg-success hover:brightness-110 text-white px-5 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50"
            >
              {isSubmitting ? 'Salvando...' : 'Lançar crédito'}
            </button>
          </div>
        </form>
    </Modal>
  );
}
