'use client';

import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { PageScene } from './lazy';
import type { PageKind } from './page-scene';

/**
 * Título de tela com o objeto 3D daquela tela ao lado. O objeto tem coluna
 * própria: nunca passa por cima do título nem do subtítulo, e cabe abaixo da
 * barra do topo. Só a borda vazia da cena transborda (margens negativas).
 * No celular o subtítulo ocupa a largura toda, embaixo dos dois.
 * Clique no objeto: ele pula e solta moedas. Arraste: gira.
 */
export function PageTitle3D({
  kind,
  subtitle,
  className,
  children,
}: {
  kind: PageKind;
  subtitle?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('grid min-w-0 grid-cols-[auto_minmax(4rem,7rem)] sm:grid-cols-[auto_10rem] items-center justify-start gap-x-2', className)}>
      <h1 className={cn('font-display text-[1.7rem] font-bold leading-tight tracking-tight sm:text-3xl', subtitle && 'sm:self-end')}>
        {children}
      </h1>
      <PageScene kind={kind} className={cn('-my-3 h-20 min-w-0 sm:-my-6 sm:h-28', subtitle && 'sm:row-span-2')} />
      {/* w-0 + min-w-full: ocupa a largura toda sem alargar as colunas de cima */}
      {subtitle && (
        <p className="col-span-2 mt-1 w-0 min-w-full text-sm text-muted-foreground sm:col-span-1 sm:w-auto sm:min-w-0 sm:max-w-md sm:self-start">
          {subtitle}
        </p>
      )}
    </div>
  );
}
