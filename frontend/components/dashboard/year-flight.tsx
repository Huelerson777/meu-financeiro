'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Plane, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal, ModalCloseButton } from '@/components/ui/modal';
import { YearFlightScene } from '@/components/three/lazy';
import { useReducedMotion } from '@/stores/motion-store';
import { useSceneStore } from '@/stores/scene-store';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/currency';
import { buildFlight, describeStop, type Flight } from '@/utils/year-flight';

/*
 * "Voo pelo ano": o ano da pessoa em tela cheia, mês a mês, com os números de
 * verdade. A cena fica em components/three/year-flight-scene.tsx; aqui estão os
 * controles (botões, setas do teclado, roda do mouse, arrastar) e os textos,
 * que contam tudo mesmo onde não há 3D.
 */

const STOP_MS = 3400;

type Months = { receitas: number; despesas: number }[];

/** Botão que abre o voo. Some quando o ano ainda não tem lançamentos. */
export function YearFlightButton({ year, months, className }: { year: number; months: Months; className?: string }) {
  const [open, setOpen] = useState(false);
  const flight = buildFlight(months);
  if (!flight) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Voar pelo ano de ${year}`}
        title={`Voar pelo ano de ${year}`}
        className={cn(
          'tap-target group relative flex h-10 items-center gap-2 rounded-full bg-primary/10 px-3.5 text-sm font-semibold text-primary transition-theme hover:bg-primary/15 active:scale-[0.97]',
          className,
        )}
      >
        <Plane className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        <span className="hidden sm:inline">Voar pelo ano</span>
      </button>
      {open && <YearFlight year={year} flight={flight} onClose={() => setOpen(false)} />}
    </>
  );
}

function YearFlight({ year, flight, onClose }: { year: number; flight: Flight; onClose: () => void }) {
  const still = useReducedMotion();
  const setCovered = useSceneStore((s) => s.setCovered);
  // Os números de quando abriu: uma busca por trás não pode remontar a cidade no meio do voo.
  const [{ stops, best, income, expense, left }] = useState(flight);
  const [scene] = useState(flight);
  const end = stops.length; // depois do último mês vem a vista do ano inteiro
  const [stop, setStop] = useState(0);
  const [playing, setPlaying] = useState(!still);

  useEffect(() => {
    setCovered(true);
    // a roda do mouse muda de mês; sem isto ela também rolaria a página atrás
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    return () => {
      setCovered(false);
      root.style.overflow = '';
    };
  }, [setCovered]);

  useEffect(() => {
    if (!playing) return;
    if (stop >= end) {
      setPlaying(false);
      return;
    }
    // o primeiro trecho é mais longo: a câmera ainda está chegando na cidade
    const id = setTimeout(() => setStop((s) => Math.min(end, s + 1)), stop === 0 ? STOP_MS + 900 : STOP_MS);
    return () => clearTimeout(id);
  }, [playing, stop, end]);

  const go = useCallback(
    (to: number | ((s: number) => number)) => {
      setPlaying(false);
      setStop((s) => Math.max(0, Math.min(end, typeof to === 'function' ? to(s) : to)));
    },
    [end],
  );
  const toggle = useCallback(() => {
    if (stop >= end) setStop(0);
    setPlaying((p) => !p || stop >= end);
  }, [stop, end]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') go((s) => s + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') go((s) => s - 1);
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) toggle();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, toggle]);

  // Roda do mouse: um mês por gesto, e não um por evento (o trackpad manda dezenas).
  const wheelAt = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 8 || e.timeStamp - wheelAt.current < 420) return;
    wheelAt.current = e.timeStamp;
    go((s) => s + (e.deltaY > 0 ? 1 : -1));
  };
  const drag = useRef<number | null>(null);
  const onDragEnd = (e: React.PointerEvent) => {
    const dx = drag.current === null ? 0 : e.clientX - drag.current;
    drag.current = null;
    if (Math.abs(dx) > 45) go((s) => s + (dx < 0 ? 1 : -1));
  };

  const month = stop < end ? stops[stop] : null;
  const rows = month
    ? [
        { label: 'Entrou', value: month.income, dot: 'bg-[#3ecc98]' },
        { label: 'Saiu', value: month.expense, dot: 'bg-[#ff8f78]' },
      ]
    : [
        { label: 'Entrou', value: income, dot: 'bg-[#3ecc98]' },
        { label: 'Saiu', value: expense, dot: 'bg-[#ff8f78]' },
      ];
  const rest = month ? month.left : left;

  return (
    <Modal
      onClose={onClose}
      label={`Voo pelo ano de ${year}`}
      overlayClassName="bg-[#050d0b] backdrop-blur-none sm:p-0"
      className="flight-panel dark h-[100dvh] max-h-none max-w-none overflow-hidden rounded-none border-0 bg-[#050d0b] text-foreground sm:max-h-none sm:rounded-none"
    >
      <div
        className="absolute inset-0 touch-none"
        onWheel={onWheel}
        onPointerDown={(e) => (drag.current = e.clientX)}
        onPointerUp={onDragEnd}
        onPointerCancel={() => (drag.current = null)}
      >
        <YearFlightScene flight={scene} stop={stop} className="absolute inset-0" />
      </div>
      {/* sombra atrás dos textos, para o contraste não depender da cena */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#050d0b] to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#050d0b] to-transparent" />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold sm:text-2xl">Seu {year} visto do alto</h2>
            <p className="mt-1 max-w-[26rem] text-sm text-muted-foreground">
              Quando sobra, a estrada sobe. Quando falta, ela desce.
            </p>
          </div>
          <ModalCloseButton label="Fechar o voo" className="pointer-events-auto m-0 bg-white/10 text-white hover:bg-white/20 hover:text-white" />
        </div>

        <div className="flex flex-col gap-4 sm:gap-5">
          <div
            key={stop}
            aria-live={playing ? 'off' : 'polite'}
            className="tech-edge w-full max-w-[21rem] animate-rise rounded-2xl bg-[#0c1713]/85 p-4 sm:p-5"
          >
            <p className="font-display text-lg font-bold">{month ? month.name : 'O ano até aqui'}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {month ? describeStop(month, best) : best ? `${best.name} foi o mês em que mais sobrou.` : 'Este é o retrato do seu ano.'}
            </p>
            <dl className="mt-3 space-y-1.5 text-sm">
              {rows.map((r) => (
                <div key={r.label} className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-muted-foreground">
                    <span aria-hidden className={cn('h-2 w-2 rounded-full', r.dot)} /> {r.label}
                  </dt>
                  <dd className="font-num font-semibold">{formatCurrency(r.value)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-2">
                <dt className="text-muted-foreground">{rest < 0 ? 'Faltou' : 'Sobrou'}</dt>
                <dd className={cn('font-num font-bold', rest < 0 ? 'text-danger' : 'text-success')}>{formatCurrency(Math.abs(rest))}</dd>
              </div>
              {month && stop > 0 && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">No ano até aqui</dt>
                  <dd className="font-num font-semibold">{formatCurrency(month.total)}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
            <Button size="icon" className="h-11 w-11 shrink-0" onClick={toggle} aria-label={playing ? 'Pausar' : stop >= end ? 'Voar de novo' : 'Continuar o voo'}>
              {playing ? <Pause className="h-4 w-4" /> : stop >= end ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
            <Button size="icon" variant="ghost" className="hidden h-11 w-11 shrink-0 hover:bg-white/10 sm:inline-flex" disabled={stop === 0} onClick={() => go((s) => s - 1)} aria-label="Mês anterior">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <ol className="flex min-w-0 flex-1 sm:max-w-3xl">
              {[...stops.map((s) => ({ key: s.month, short: s.name.slice(0, 3), name: s.name })), { key: 12, short: 'Ano', name: 'O ano inteiro' }].map((s, i) => (
                <li key={s.key} className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-label={s.name}
                    aria-current={i === stop ? 'step' : undefined}
                    className="group flex h-11 w-full flex-col justify-center gap-1.5 px-[1.5px] focus-visible:outline-none sm:px-0.5"
                  >
                    <span className={cn('h-1 w-full rounded-full transition-colors duration-300 group-focus-visible:ring-2 group-focus-visible:ring-primary', i <= stop ? 'bg-primary' : 'bg-white/20 group-hover:bg-white/40')} />
                    <span className={cn('truncate text-center text-xs font-medium', i === stop ? 'text-foreground' : 'text-muted-foreground', stops.length > 7 && 'hidden sm:block')}>
                      {s.short}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <Button size="icon" variant="ghost" className="hidden h-11 w-11 shrink-0 hover:bg-white/10 sm:inline-flex" disabled={stop >= end} onClick={() => go((s) => s + 1)} aria-label="Próximo mês">
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
