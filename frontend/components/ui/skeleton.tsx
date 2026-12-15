import { cn } from '@/utils/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} />;
}

/**
 * Esqueleto de lista (ícone + duas linhas + valor), no lugar de "Carregando...".
 * `label` é lido por leitor de tela: "Carregando metas", "Carregando fatura".
 */
export function SkeletonRows({ rows = 3, label, className }: { rows?: number; label: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1', className)} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-2.5">
          <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="mt-2 h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Esqueleto de área (gráfico, cartão). Ocupa o espaço do conteúdo para não pular o layout. */
export function SkeletonBlock({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn('animate-pulse rounded-xl bg-muted', className)} />
  );
}
