'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, Pause, Play, Share2, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { Money } from '@/components/dashboard/month-story';
import { Button } from '@/components/ui/button';
import { Dim } from '@/components/ui/story';
import { Modal, ModalCloseButton } from '@/components/ui/modal';
import { RetrospectiveScene } from '@/components/three/lazy';
import type { RetroShape } from '@/components/three/retrospective-scene';
import { useDashboardSummary } from '@/hooks/use-dashboard';
import { dashboardService } from '@/services/dashboard.service';
import { useReducedMotion } from '@/stores/motion-store';
import { useFullScreenScene, useSceneStore } from '@/stores/scene-store';
import { useValuesVisibilityStore } from '@/stores/values-visibility-store';
import { cn } from '@/utils/cn';
import { buildRetrospective, isRetrospectiveSeason, retrospectiveYear, type Retrospective as Retro } from '@/utils/retrospective';
import { buildFlight } from '@/utils/year-flight';
import { CARD_H, CARD_W, drawShareCard } from './share-card';

/*
 * Retrospectiva: o ano contado em telas cheias que passam sozinhas, com uma
 * imagem para compartilhar no fim. Os cálculos ficam em utils/retrospective.ts
 * e as partículas em components/three/retrospective-scene.tsx.
 */

const SLIDE_SECONDS = 7;
const HOLD_MS = 280;

/**
 * Convite para a retrospectiva. No Resumo fica sempre; no Início (`seasonal`),
 * só na virada do ano, e a pessoa pode dispensar.
 */
export function RetrospectiveBanner({ seasonal = false, className }: { seasonal?: boolean; className?: string }) {
  const [now] = useState(() => new Date());
  const year = retrospectiveYear(now);
  const dismissKey = `poupay:retrospectiva-${year}`;
  // começa escondido: o servidor não sabe se foi dispensado
  const [hidden, setHidden] = useState(seasonal);
  useEffect(() => {
    if (seasonal) setHidden(!isRetrospectiveSeason(now) || localStorage.getItem(dismissKey) === 'vista');
  }, [seasonal, now, dismissKey]);

  const { data, isLoading } = useDashboardSummary({ month: year === now.getFullYear() ? now.getMonth() + 1 : 12, year });
  const ready = !!data && buildFlight(data.monthlyFlow ?? []) !== null;
  const [open, setOpen] = useState(false);
  const wanted = useSceneStore((s) => s.wanted === 'retrospective') && !seasonal;
  const want = useSceneStore((s) => s.want);
  useEffect(() => {
    if (!wanted || isLoading) return;
    want(null);
    if (ready) setOpen(true);
    else if (data) toast.info(`A retrospectiva aparece quando ${year} tiver lançamentos.`);
  }, [wanted, want, isLoading, ready, data, year]);

  if (!ready || (hidden && !open)) return null;
  return (
    <>
      <div className={cn('retro-banner relative overflow-hidden rounded-[1.75rem] text-white print:hidden', className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex w-full items-center gap-4 rounded-[1.75rem] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white sm:px-6"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
            <Sparkles aria-hidden className="h-5 w-5" />
          </span>
          <span className={cn('min-w-0 flex-1', seasonal && 'pr-10')}>
            <span className="block font-display text-lg font-bold leading-tight">Sua retrospectiva de {year}</span>
            <span className="mt-0.5 block text-sm text-white/80">O ano inteiro contado em um minuto.</span>
          </span>
          {!seasonal && <ChevronRight aria-hidden className="h-5 w-5 shrink-0 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />}
        </button>
        {seasonal && (
          <button
            type="button"
            aria-label="Dispensar a retrospectiva"
            onClick={() => {
              localStorage.setItem(dismissKey, 'vista');
              setHidden(true);
            }}
            className="tap-target absolute right-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-white/80 transition-theme hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {open && data && <RetrospectiveShow year={year} flow={data.monthlyFlow} now={now} onClose={() => setOpen(false)} />}
    </>
  );
}

interface Slide {
  shape: RetroShape;
  label: string;
  title: ReactNode;
  text?: ReactNode;
}

const pct = (share: number) => (share < 0.01 ? 'menos de 1%' : `${Math.round(share * 100)}%`);

function slidesOf(r: Retro): Slide[] {
  const slides: Slide[] = [
    {
      shape: 'year',
      label: 'Abertura',
      title: `Seu ${r.year} em números`,
      text: `O que ${r.counted === 1 ? 'um mês' : `${r.counted} meses`} de lançamentos ${r.counted === 1 ? 'conta' : 'contam'}${r.ongoing ? ' até aqui' : ''}.`,
    },
    {
      shape: 'flow',
      label: 'O que entrou e saiu',
      title: (
        <>
          <Dim>Entraram</Dim> <Money value={r.income} className="text-success" /> <Dim>e saíram</Dim> <Money value={r.expense} className="text-danger" />
          <Dim>.</Dim>
        </>
      ),
      text: r.counted > 1 ? `Sobrou dinheiro em ${r.positive} de ${r.counted} meses.` : undefined,
    },
  ];
  if (r.savedPct !== null) {
    slides.push({
      shape: 'saved',
      label: 'Quanto ficou',
      title: (
        <>
          <Dim>De cada R$ 100 que entraram,</Dim> R$ {r.savedPct} <Dim>ficaram com você.</Dim>
        </>
      ),
      text: (
        <>
          No ano, sobraram <Money value={r.left} className="font-semibold text-foreground" />.
        </>
      ),
    });
  }
  slides.push({
    shape: 'months',
    label: 'Mês a mês',
    title: r.best ? (
      <>
        {r.best.name} <Dim>foi o mês em que mais sobrou:</Dim> <Money value={r.best.left} className="text-warning" />
        <Dim>.</Dim>
      </>
    ) : (
      'A sobra de cada mês'
    ),
    text: r.months.some((m) => m !== null && m < 0) ? 'Para cima, os meses em que sobrou. Para baixo, os que faltou.' : 'Cada coluna é a sobra de um mês.',
  });
  const top = r.categories[0];
  if (top) {
    slides.push({
      shape: 'categories',
      label: 'Para onde foi',
      title: (
        <>
          {top.name} <Dim>levou</Dim> {pct(top.share)} <Dim>do que saiu.</Dim>
        </>
      ),
      text: (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          {r.categories.slice(1).map((c) => (
            <li key={c.key} className="flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
              {c.name} <span className="font-num font-semibold text-foreground">{pct(c.share)}</span>
            </li>
          ))}
        </ul>
      ),
    });
  }
  slides.push({ shape: 'finale', label: 'Compartilhar', title: 'Leve seu ano com você' });
  return slides;
}

function RetrospectiveShow({ year, flow, now, onClose }: { year: number; flow: { receitas: number; despesas: number }[]; now: Date; onClose: () => void }) {
  useFullScreenScene();
  const still = useReducedMotion();
  const active = useMemo(() => flow.flatMap((m, i) => (Number(m.receitas) > 0 || Number(m.despesas) > 0 ? [i + 1] : [])), [flow]);
  const categories = useQueries({
    queries: active.map((month) => ({
      queryKey: ['dashboard', 'expenses-by-category', month, year],
      queryFn: () => dashboardService.getExpensesByCategory({ month, year }),
      staleTime: 5 * 60_000,
    })),
  });
  const settled = categories.every((q) => !q.isLoading);
  // Os números de quando ficou pronto: uma busca por trás não troca a história no meio.
  const [retro, setRetro] = useState<Retro | null>(null);
  useEffect(() => {
    if (retro || !settled) return;
    // faltando um mês, as porcentagens sairiam erradas: melhor contar sem as categorias
    const complete = categories.every((q) => q.data);
    setRetro(buildRetrospective(year, flow, complete ? categories.map((q) => q.data!) : [], now));
  }, [retro, settled, categories, year, flow, now]);

  const slides = useMemo(() => (retro ? slidesOf(retro) : []), [retro]);
  const [index, setIndex] = useState(0);
  const [wantsPlay, setPlaying] = useState(true);
  const playing = wantsPlay && !still;
  const [holding, setHolding] = useState(false);
  const last = slides.length - 1;
  const slide = slides[index];
  const finale = index === last && slides.length > 0;

  const go = useCallback((by: number) => setIndex((i) => Math.max(0, Math.min(last, i + by))), [last]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button, input')) setPlaying((p) => !p);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Toque curto passa (ou volta, no terço esquerdo). Segurar pausa para ler.
  const press = useRef<{ x: number; at: number } | null>(null);
  const release = (e: React.PointerEvent) => {
    const start = press.current;
    press.current = null;
    setHolding(false);
    if (!start || e.type !== 'pointerup') return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
    else if (e.timeStamp - start.at < HOLD_MS) go(e.clientX < window.innerWidth / 3 ? -1 : 1);
  };

  return (
    <Modal
      onClose={onClose}
      label={`Retrospectiva de ${year}`}
      overlayClassName="bg-[#050d0b] backdrop-blur-none sm:p-0"
      className="flight-panel dark h-[100dvh] max-h-none max-w-none overflow-hidden rounded-none border-0 bg-[#050d0b] text-foreground sm:max-h-none sm:rounded-none"
    >
      <div
        className="absolute inset-0 touch-none select-none"
        onPointerDown={(e) => {
          press.current = { x: e.clientX, at: e.timeStamp };
          setHolding(true);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        <RetrospectiveScene retro={retro} shape={slide?.shape ?? 'cloud'} className="absolute inset-0" />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#050d0b] to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#050d0b] via-[#050d0b]/80 to-transparent" />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-8">
        <div className="flex items-center gap-2">
          <ol className="pointer-events-auto flex min-w-0 flex-1 gap-1.5">
            {slides.map((s, i) => (
              <li key={s.shape} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={s.label}
                  aria-current={i === index ? 'step' : undefined}
                  className="group flex h-11 w-full items-center focus-visible:outline-none"
                >
                  <span className="block h-1 w-full overflow-hidden rounded-full bg-white/20 group-hover:bg-white/35 group-focus-visible:ring-2 group-focus-visible:ring-primary">
                    <span
                      key={i === index ? `on-${index}` : 'off'}
                      onAnimationEnd={() => go(1)}
                      className={cn('block h-full origin-left rounded-full bg-white', i > index && 'scale-x-0', i === index && playing && !finale && 'retro-progress')}
                      style={i === index && playing && !finale ? { animationDuration: `${SLIDE_SECONDS}s`, animationPlayState: holding ? 'paused' : 'running' } : undefined}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {slides.length > 0 && !finale && !still && (
            <Button size="icon" variant="ghost" className="pointer-events-auto h-11 w-11 shrink-0 text-white hover:bg-white/10 hover:text-white" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pausar' : 'Continuar'}>
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
          )}
          <ModalCloseButton label="Fechar a retrospectiva" className="pointer-events-auto m-0 bg-white/10 text-white hover:bg-white/20 hover:text-white" />
        </div>

        {finale && retro ? (
          <ShareStep retro={retro} />
        ) : (
          <div className="flex items-end justify-between gap-4">
            <div key={index} aria-live={playing ? 'off' : 'polite'} className="max-w-2xl animate-rise">
              {slide ? (
                <>
                  <h2 className="font-display text-[1.75rem] font-bold leading-[1.15] tracking-tight sm:text-5xl">{slide.title}</h2>
                  {slide.text && <div className="mt-3 text-base text-muted-foreground sm:text-lg">{slide.text}</div>}
                </>
              ) : (
                <p role="status" className="font-display text-2xl font-bold sm:text-4xl">Juntando o seu ano…</p>
              )}
            </div>
            <div className="pointer-events-auto hidden shrink-0 gap-2 sm:flex">
              <Button size="icon" variant="ghost" className="h-11 w-11 hover:bg-white/10" disabled={index === 0} onClick={() => go(-1)} aria-label="Voltar">
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-11 w-11 hover:bg-white/10" disabled={!slide} onClick={() => go(1)} aria-label="Avançar">
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function ShareStep({ retro }: { retro: Retro }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [showValues, setShowValues] = useState(false);
  // com os valores ocultos no app, a imagem nem oferece mostrar
  const valuesHidden = useValuesVisibilityStore((s) => s.hidden);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    if (canvas.current) drawShareCard(canvas.current, retro, showValues);
  }, [retro, showValues]);
  useEffect(() => {
    // só celulares e alguns navegadores compartilham arquivos; nos outros, baixar resolve
    const probe = new File([''], 'x.png', { type: 'image/png' });
    setCanShare(!!navigator.canShare?.({ files: [probe] }));
  }, []);

  const name = `retrospectiva-${retro.year}.png`;
  const image = () => new Promise<Blob | null>((done) => (canvas.current ? canvas.current.toBlob(done, 'image/png') : done(null)));
  const download = async () => {
    const blob = await image();
    if (!blob) return void toast.error('Não deu para criar a imagem. Tente de novo.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const share = async () => {
    const blob = await image();
    if (!blob) return void toast.error('Não deu para criar a imagem. Tente de novo.');
    try {
      await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') toast.error('Não deu para compartilhar. Baixe a imagem e envie por onde preferir.');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 animate-rise flex-col items-center justify-center gap-4 sm:flex-row sm:gap-12">
      <canvas
        ref={canvas}
        width={CARD_W}
        height={CARD_H}
        role="img"
        aria-label={`Imagem da sua retrospectiva de ${retro.year}${showValues ? ', com valores em reais' : ', só com porcentagens'}`}
        className="min-h-0 w-auto max-w-full shrink rounded-3xl shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/10 [height:min(52dvh,30rem)] sm:[height:min(76dvh,42rem)]"
      />
      <div className="pointer-events-auto flex w-full max-w-sm flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-4xl">Leve seu ano com você</h2>
        {!valuesHidden && <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted-foreground">
          <input type="checkbox" checked={showValues} onChange={(e) => setShowValues(e.target.checked)} className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))] [color-scheme:dark]" />
          Mostrar os valores em reais
        </label>}
        <div className="flex flex-wrap gap-2">
          {canShare && (
            <Button size="lg" onClick={share}>
              <Share2 className="h-4 w-4" /> Compartilhar
            </Button>
          )}
          <Button size="lg" variant={canShare ? 'ghost' : 'default'} className={cn(canShare && 'bg-white/10 text-white hover:bg-white/20 hover:text-white')} onClick={download}>
            <Download className="h-4 w-4" /> Baixar imagem
          </Button>
        </div>
      </div>
    </div>
  );
}
