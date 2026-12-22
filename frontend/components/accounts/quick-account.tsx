'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { accountsService } from '@/services/accounts.service';
import { notifyError } from '@/utils/error-message';

interface QuickAccountProps {
  /** Por que a conta é necessária ali, em uma frase. */
  reason: string;
  onCreated: (accountId: string) => void;
}

/**
 * Cria uma conta sem sair do que a pessoa estava fazendo. Fica dentro de outros
 * formulários, então não é um <form>: o Enter cria a conta em vez de enviar o
 * de fora. O resto (cor, logo, tipo) se ajusta depois em Contas.
 */
export function QuickAccount({ reason, onCreated }: QuickAccountProps) {
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const valid = name.trim().length >= 2;

  const create = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const account = await accountsService.create({
        name: name.trim(),
        type: 'CHECKING',
        initialBalance: parseFloat(balance) || 0,
      });
      // A conta precisa estar na lista antes de ser marcada.
      await queryClient.invalidateQueries({ queryKey: ['accounts'] });
      onCreated(account.id);
      toast.success(`Conta ${name.trim()} criada.`);
    } catch (err) {
      notifyError(err, 'criar a conta');
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    create();
  };

  return (
    <div className="flex w-full flex-col gap-3 rounded-2xl bg-foreground/[0.04] p-4">
      <p className="text-sm text-muted-foreground">{reason}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
          Nome da conta
          <Input value={name} maxLength={80} placeholder="Ex: Nubank" onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
          Saldo antes deste lançamento
          <Input
            type="number"
            step="0.01"
            inputMode="decimal"
            placeholder="0,00"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>
      <Button type="button" variant="soft" className="w-fit" disabled={!valid} isLoading={saving} onClick={create}>
        Criar conta
      </Button>
    </div>
  );
}
