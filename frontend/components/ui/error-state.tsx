import { RotateCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

interface ErrorStateProps {
  /** Completa "Não deu para carregar ___", com artigo: "seus lançamentos". */
  what: string;
  onRetry: () => void;
  /** Dentro de um card, sem ícone e com menos espaço. */
  compact?: boolean;
  className?: string;
}

/**
 * A tela não conseguiu buscar os dados. Nunca mostre o estado vazio nesse caso:
 * "Nenhuma conta" ou "Tudo em dia" faria a pessoa achar que perdeu algo, ou que
 * não deve nada.
 */
export function ErrorState({ what, onRetry, compact, className }: ErrorStateProps) {
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 text-center', compact ? 'py-6' : 'py-12', className)}>
      {!compact && (
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-warning/10 text-warning">
          <WifiOff className="h-6 w-6" strokeWidth={1.6} />
        </span>
      )}
      <p className={cn('font-display font-bold tracking-tight', compact ? 'text-base' : 'text-lg')}>Não deu para carregar {what}</p>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Seus dados continuam salvos. Confira sua internet e tente de novo.
      </p>
      <Button variant="outline" size={compact ? 'sm' : 'default'} className="mt-4" onClick={onRetry}>
        <RotateCw className="h-4 w-4" strokeWidth={1.9} /> Tentar de novo
      </Button>
    </div>
  );
}
