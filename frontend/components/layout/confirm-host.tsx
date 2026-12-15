'use client';

import { AlertTriangle, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useConfirmStore } from '@/utils/notify';
import { cn } from '@/utils/cn';

/** Diálogo de confirmação global (montado uma vez no layout raiz) — ver `confirmDialog`. */
export function ConfirmHost() {
  const { open, message, destructive, answer } = useConfirmStore();

  if (!open) return null;

  const Icon = destructive ? AlertTriangle : HelpCircle;

  return (
    <Modal
      role="alertdialog"
      label={message}
      onClose={() => answer(false)}
      closeOnBackdrop
      className="max-w-sm p-6 pb-8 sm:pb-6"
    >
      <span
        className={cn(
          'flex h-11 w-11 items-center justify-center rounded-md',
          destructive ? 'bg-danger/10 text-danger' : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <p className="mt-4 text-[0.95rem] font-medium leading-relaxed">{message}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" data-modal-close>
          Cancelar
        </Button>
        <Button variant={destructive ? 'destructive' : 'default'} onClick={() => answer(true)} autoFocus>
          {destructive ? 'Confirmar' : 'Continuar'}
        </Button>
      </div>
    </Modal>
  );
}
