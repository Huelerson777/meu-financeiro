import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/**
 * Moldura das cenas dentro das telas: vidro, luz na borda e uma linha curta
 * dizendo o que se vê. Some para o leitor de tela: tudo o que a cena mostra
 * precisa estar também em texto na página.
 */
export function ScenePanel({ hint, className, children }: { hint: string; className?: string; children: ReactNode }) {
  return (
    <div aria-hidden className={cn('tech-edge relative overflow-hidden rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86]', className)}>
      {children}
      <p className="pointer-events-none absolute inset-x-5 top-4 text-xs text-muted-foreground sm:inset-x-6 sm:top-5">{hint}</p>
    </div>
  );
}
