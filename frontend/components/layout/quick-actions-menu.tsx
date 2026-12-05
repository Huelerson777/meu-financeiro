'use client';

import { ArrowLeftRight, FileUp, Plus, Repeat, Target, TrendingUp } from 'lucide-react';
import { FloatingMenu, MenuItem } from '@/components/ui/floating-menu';
import { cn } from '@/utils/cn';

/**
 * Botão "Novo" do topo: atalhos para criar as coisas mais comuns sem
 * passar pelo menu lateral.
 */
export function QuickActionsMenu() {
  return (
    <FloatingMenu
      align="end"
      panelClassName="w-72"
      renderTrigger={(p, open) => (
        <button
          type="button"
          {...p}
          className="btn-sheen mr-1 hidden h-9 items-center gap-1.5 rounded-full bg-primary pl-3 pr-4 text-sm font-semibold text-primary-foreground shadow-[0_8px_18px_-10px_hsl(var(--primary)/0.8)] transition-theme active:scale-[0.97] md:flex"
        >
          <Plus className={cn('h-4 w-4 transition-transform duration-300', open && 'rotate-45')} strokeWidth={2.4} />
          Novo
        </button>
      )}
    >
      {(close) => (
        <div className="flex flex-col">
          <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground/80">Criar</p>
          <MenuItem icon={ArrowLeftRight} title="Lançamento" description="Despesa, receita ou transferência" href="/transactions?new=1" onSelect={close} />
          <MenuItem icon={Repeat} title="Conta recorrente" description="Aluguel, assinatura, salário" href="/recurring-bills" onSelect={close} />
          <MenuItem icon={Target} title="Meta" description="Viagem, reserva, um sonho" href="/goals" onSelect={close} />
          <MenuItem icon={TrendingUp} title="Investimento" description="Registre uma aplicação" href="/investments" onSelect={close} />
          <div className="my-1 h-px bg-border/60" />
          <MenuItem icon={FileUp} title="Importar extrato" description="OFX ou CSV do banco" href="/import" onSelect={close} />
        </div>
      )}
    </FloatingMenu>
  );
}
