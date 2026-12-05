'use client';

import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { PageScene } from './lazy';
import type { PageKind } from './page-scene';

/**
 * Título de tela com o objeto 3D daquela tela logo ao lado. As margens
 * negativas fazem o objeto "transbordar" sem empurrar o resto do cabeçalho.
 * Clique no objeto: ele pula e solta moedas. Arraste: gira.
 */
export function PageTitle3D({ kind, className, children }: { kind: PageKind; className?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <h1 className={cn('font-display text-[1.7rem] font-bold leading-tight tracking-tight sm:text-3xl', className)}>{children}</h1>
      <PageScene kind={kind} className="-my-12 h-32 w-40 shrink-0 sm:-my-14 sm:h-36 sm:w-52" />
    </div>
  );
}
