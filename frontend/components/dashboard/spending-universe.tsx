'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Orbit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal, ModalCloseButton } from '@/components/ui/modal';
import { SpendingUniverseScene } from '@/components/three/lazy';
import { useFullScreenScene, useSceneStore } from '@/stores/scene-store';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/currency';
import type { Planet, Universe } from '@/utils/spending-universe';
import { MONTH_NAMES } from '@/utils/year-flight';

/*
 * "Universo de gastos": as categorias do mês como planetas, em tela cheia. A
 * cena fica em components/three/spending-universe-scene.tsx; aqui estão os
 * controles e os textos, que contam tudo mesmo onde não há 3D.
 */

interface Props {
  universe: Universe | null;
  month: number;
  year: number;
  /** Abre os lançamentos da categoria. */
  onOpenCategory: (categoryId: string) => void;
}

export function SpendingUniverseButton({ universe, className, ...rest }: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  const wanted = useSceneStore((s) => s.wanted === 'universe');
  const want = useSceneStore((s) => s.want);
  useEffect(() => {
    if (!wanted || !universe) return;
    want(null);
    setOpen(true);
  }, [wanted, universe, want]);

  if (!universe) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ver o universo de gastos"
        title="Ver o universo de gastos"
        className={cn(
          'tap-target group flex h-10 items-center gap-2 rounded-full bg-primary/10 px-3 text-sm font-semibold text-primary transition-theme hover:bg-primary/15 active:scale-[0.97]',
          className,
        )}
      >
        <Orbit className="h-4 w-4 transition-transform duration-500 ease-out-expo group-hover:rotate-90" />
        <span className="hidden 2xl:inline">Universo de gastos</span>
      </button>
      {open && <SpendingUniverse universe={universe} {...rest} onClose={() => setOpen(false)} />}
    </>
  );
}

const percent = (share: number) => (share < 0.01 ? 'menos de 1%' : `${Math.round(share * 100)}%`);

function compare(p: Planet): string {
  if (p.delta === null) return p.categoryId ? 'Não houve gasto aqui no mês anterior.' : 'As categorias menores, juntas.';
  if (Math.abs(p.delta) < 1) return 'O mesmo que no mês anterior.';
  return `${formatCurrency(Math.abs(p.delta))} ${p.delta > 0 ? 'a mais' : 'a menos'} que no mês anterior.`;
}

function SpendingUniverse({ universe, month, year, onOpenCategory, onClose }: Props & { universe: Universe; onClose: () => void }) {
  useFullScreenScene();
  // Os números de quando abriu: uma busca por trás não pode trocar os planetas no meio da visita.
  const [{ planets, total }] = useState(universe);
  const [scene] = useState(universe);
  const [selected, setSelected] = useState<number | null>(null);
  const view = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const planet = selected === null ? null : planets[selected];

  const visit = useCallback((i: number | null) => {
    view.current = { yaw: 0, pitch: 0, zoom: 1 };
    setSelected(i);
  }, []);
  const step = useCallback(
    (by: number) => visit(selected === null ? (by > 0 ? 0 : planets.length - 1) : (selected + by + planets.length) % planets.length),
    [visit, selected, planets.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
      // Esc sai do planeta primeiro. Só na vista geral ele fecha a tela.
      else if (e.key === 'Escape' && selected !== null) visit(null);
      else return;
      e.preventDefault();
    };
    // em `document`, antes do Esc do Modal, que escuta em `window`
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [step, visit, selected]);

  const drag = useRef<{ x: number; y: number } | null>(null);
  const over = planet?.budget != null && planet.total > planet.budget;

  return (
    <Modal
      onClose={onClose}
      label="Universo de gastos"
      overlayClassName="bg-[#040a09] backdrop-blur-none sm:p-0"
      className="flight-panel dark h-[100dvh] max-h-none max-w-none overflow-hidden rounded-none border-0 bg-[#040a09] text-foreground sm:max-h-none sm:rounded-none"
    >
      <div
        className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => {
          if (!drag.current) return;
          view.current.yaw += (e.clientX - drag.current.x) * 0.005;
          view.current.pitch = Math.max(-1.2, Math.min(1.2, view.current.pitch + (e.clientY - drag.current.y) * 0.004));
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => {
          view.current.zoom = Math.max(0.55, Math.min(1.7, view.current.zoom * (1 + Math.sign(e.deltaY) * 0.08)));
        }}
      >
        <SpendingUniverseScene universe={scene} selected={selected} onSelect={visit} view={view} className="absolute inset-0" />
      </div>
      {/* sombra atrás dos textos, para o contraste não depender da cena */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#040a09] to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#040a09] to-transparent" />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold sm:text-2xl">Seu universo de gastos</h2>
            <p className="mt-1 max-w-[26rem] text-sm text-muted-foreground">
              Cada planeta é uma categoria. Quanto maior, mais dinheiro foi para lá.
            </p>
          </div>
          <ModalCloseButton label="Fechar o universo" className="pointer-events-auto m-0 bg-white/10 text-white hover:bg-white/20 hover:text-white" />
        </div>

        <div className="flex min-h-0 flex-col gap-4 sm:gap-5">
          <div
            key={planet?.key ?? 'todos'}
            aria-live="polite"
            className="tech-edge w-full max-w-[21rem] animate-rise rounded-2xl bg-[#0c1713]/85 p-4 sm:p-5"
          >
            <p className="text-sm text-muted-foreground">
              {planet ? `${percent(planet.share)} do que saiu em ${MONTH_NAMES[month - 1].toLowerCase()}` : `Saiu em ${MONTH_NAMES[month - 1].toLowerCase()} de ${year}`}
            </p>
            <p className="mt-0.5 font-display text-lg font-bold">{planet ? planet.name : 'Tudo junto'}</p>
            <p className="font-num mt-1 text-2xl font-bold">{formatCurrency(planet ? planet.total : total)}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {planet ? compare(planet) : `${planets[0].name} é o maior planeta, com ${percent(planets[0].share)} do total.`}
            </p>
            {planet?.budget != null && (
              <p className={cn('mt-1 text-sm', over ? 'font-semibold text-danger' : 'text-muted-foreground')}>
                {over
                  ? `Passou ${formatCurrency(planet.total - planet.budget)} do orçamento.`
                  : `Ainda cabem ${formatCurrency(planet.budget - planet.total)} no orçamento.`}
              </p>
            )}
            {planet && (
              <div className="pointer-events-auto mt-4 flex flex-wrap gap-2">
                {planet.categoryId && (
                  <Button onClick={() => onOpenCategory(planet.categoryId!)}>
                    Ver lançamentos <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
                <Button variant="ghost" className="hover:bg-white/10" onClick={() => visit(null)}>
                  Ver todos
                </Button>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
            <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0 hover:bg-white/10" onClick={() => step(-1)} aria-label="Planeta anterior">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <ul className="scrollbar-none flex min-w-0 flex-1 gap-1.5 overflow-x-auto sm:flex-none">
              {planets.map((p, i) => (
                <li key={p.key} className="shrink-0">
                  <button
                    type="button"
                    ref={(el) => {
                      if (el && i === selected) el.scrollIntoView({ block: 'nearest', inline: 'center' });
                    }}
                    onClick={() => visit(i === selected ? null : i)}
                    aria-pressed={i === selected}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-theme focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      i === selected ? 'bg-white/20 text-white' : 'bg-white/[0.07] text-white/80 hover:bg-white/15',
                    )}
                  >
                    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
            <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0 hover:bg-white/10" onClick={() => step(1)} aria-label="Próximo planeta">
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
