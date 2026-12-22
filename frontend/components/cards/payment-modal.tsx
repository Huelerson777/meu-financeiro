'use client';

import { useState } from 'react';
import { notifyError } from '@/utils/error-message';
import { useAccounts } from '@/hooks/use-accounts';
import { failedToLoad } from '@/utils/query-state';
import { formatCurrency } from '@/utils/currency';
import { todayLocalISO } from '@/utils/date';
import { notifyAlert } from '@/utils/notify';
import { AccountAvatar } from '@/components/accounts/account-avatar';
import { QuickAccount } from '@/components/accounts/quick-account';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Modal, ModalCloseButton } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';

interface AccountOption {
  id: string;
  name: string;
  type?: string;
  color?: string;
  icon?: string;
}

interface PaymentModalProps {
  title: string;
  description?: string;
  amount: number;
  category?: { name: string; color: string } | null;
  amountEditable?: boolean;
  /** 'receive' troca os textos para recebimento (salário, receita prevista). */
  kind?: 'pay' | 'receive';
  /**
   * Conta que já vem marcada: a do lançamento, ou a conta vinculada ao cartão
   * no caso de fatura/parcela. Sem ela, a primeira conta que não é de investimento.
   */
  defaultAccountId?: string | null;
  onClose: () => void;
  onSuccess: () => void;
  onConfirm: (accountId: string, date: string, amount: number) => Promise<void>;
}

const fieldClass =
  'h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm transition-theme hover:border-foreground/25 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15';

export function PaymentModal({
  title,
  description,
  amount,
  category,
  amountEditable,
  kind = 'pay',
  defaultAccountId,
  onClose,
  onSuccess,
  onConfirm,
}: PaymentModalProps) {
  const receive = kind === 'receive';
  // Conta de investimento não aparece: pagar/receber por ela tiraria o
  // valor das despesas/receitas do mês (o Início ignora essas contas).
  // Dinheiro de investimento chega no dia a dia por resgate/transferência.
  const accountsQuery = useAccounts();
  const accounts: AccountOption[] = (accountsQuery.data?.items ?? []).filter((a) => a.type !== 'INVESTMENT');
  const [chosenAccountId, setAccountId] = useState('');
  const accountId = chosenAccountId || (accounts.find((a) => a.id === defaultAccountId) ?? accounts[0])?.id || '';
  const [date, setDate] = useState(todayLocalISO());
  const [amountValue, setAmountValue] = useState(amount.toString());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId) {
      notifyAlert(receive ? 'Selecione a conta onde o dinheiro entrou.' : 'Selecione a conta de onde vai sair o pagamento.');
      return;
    }
    const parsedAmount = parseFloat(amountValue);
    if (!parsedAmount || parsedAmount <= 0) {
      notifyAlert('Informe um valor válido.');
      return;
    }
    setIsSubmitting(true);
    try {
      await onConfirm(accountId, date, parsedAmount);
      onSuccess();
    } catch (err: any) {
      notifyError(err, receive ? 'registrar o recebimento' : 'registrar o pagamento');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
            {description && (
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="truncate">{description}</span>
                {category && (
                  <span className="inline-flex items-center gap-1 text-xs">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: category.color }} />
                    {category.name}
                  </span>
                )}
              </p>
            )}
          </div>
          <ModalCloseButton className="my-0 -mt-1.5" />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
          {amountEditable ? (
            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted-foreground">{receive ? 'Valor recebido (R$)' : 'Valor pago (R$)'}</span>
              <input
                type="number" step="0.01" min="0" inputMode="decimal" required
                value={amountValue} onChange={(e) => setAmountValue(e.target.value)}
                className={`${fieldClass} font-num text-base font-semibold`}
              />
            </label>
          ) : (
            <div className="flex items-center justify-between rounded-2xl bg-foreground/[0.04] px-4 py-3">
              <span className="text-sm text-muted-foreground">{receive ? 'Valor a receber' : 'Valor a pagar'}</span>
              <span className="font-num text-lg font-bold">{formatCurrency(amount)}</span>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">{receive ? 'Entrou na conta' : 'Pagar com a conta'}</span>
            <div className="flex flex-wrap gap-2">
              {failedToLoad(accountsQuery) ? (
                <p className="text-sm text-warning">
                  Não deu para carregar suas contas.{' '}
                  <button type="button" onClick={() => accountsQuery.refetch()} className="tap-target font-semibold underline">
                    Tentar de novo
                  </button>
                </p>
              ) : accountsQuery.isLoading ? (
                <Skeleton className="h-9 w-40 rounded-full" />
              ) : accounts.length === 0 ? (
                <QuickAccount
                  reason={receive ? 'Diga em qual conta o dinheiro entrou. Você cria a conta aqui e continua.' : 'Diga de qual conta vai sair o pagamento. Você cria a conta aqui e continua.'}
                  onCreated={setAccountId}
                />
              ) : (
                accounts.map((acc) => (
                  <Chip key={acc.id} active={accountId === acc.id} onClick={() => setAccountId(acc.id)} className="pl-1.5">
                    <AccountAvatar name={acc.name} color={acc.color} icon={acc.icon} className="h-6 w-6 rounded-full text-[10px]" />
                    {acc.name}
                    {acc.id === defaultAccountId && <span className="text-xs font-normal opacity-70">· padrão</span>}
                  </Chip>
                ))
              )}
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">{receive ? 'Data do recebimento' : 'Data do pagamento'}</span>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </label>

          <div className="flex gap-3 border-t border-border/60 pt-4">
            <Button type="button" variant="ghost" data-modal-close>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={accounts.length === 0}>
              {receive ? 'Confirmar recebimento' : 'Confirmar pagamento'}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
