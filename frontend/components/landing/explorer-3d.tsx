'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Hand, MousePointerClick } from 'lucide-react';
import { ExplorerScene } from '@/components/three/lazy';
import { explorerOrder, type ExplorerId } from '@/components/three/explorer-ids';
import { cn } from '@/utils/cn';
import { isMotionReduced } from '@/stores/motion-store';

/*
 * Seção "Explore o PouPay em 3D": o carrossel de objetos à esquerda e, à
 * direita, o que cada um representa no app. Os botões repetem o que o clique
 * na cena faz — dá pra usar só pelo teclado.
 */

const items: Record<ExplorerId, { label: string; title: string; text: string; points: string[] }> = {
  piggy: {
    label: 'Metas',
    title: 'Cada real guardado cai no cofrinho',
    text: 'Crie metas para a viagem ou a reserva de emergência e veja o progresso crescer a cada depósito.',
    points: ['Quanto falta e até quando', 'Depósitos ligados às suas contas'],
  },
  card: {
    label: 'Cartões',
    title: 'Fatura sem surpresa, frente e verso',
    text: 'Cada compra parcelada mostra em qual parcela está, a fatura fecha no dia certo e você paga tudo ou só o que escolher.',
    points: ['Fechamento e vencimento por cartão', 'Estornos caem na fatura certa'],
  },
  coins: {
    label: 'Lançamentos',
    title: 'Mande uma mensagem, a moeda cai no lugar',
    text: '“Almoço 32 no débito” no WhatsApp ou a foto do cupom: o PouPay entende e lança com categoria, valor e data.',
    points: ['WhatsApp, Claude ou manual', 'Importação via Open Finance'],
  },
  bars: {
    label: 'Fluxo de caixa',
    title: 'Entradas e saídas mês a mês',
    text: 'Acompanhe o ritmo do mês, compare com os anteriores e projete quanto vai sobrar, sem abrir planilha.',
    points: ['Projeção dos próximos meses', 'Relatórios para exportar'],
  },
  donut: {
    label: 'Categorias',
    title: 'Veja pra onde seu dinheiro vai',
    text: 'Gastos separados por categoria, fatia por fatia, com orçamento e aviso quando uma passa do limite.',
    points: ['Orçamento por categoria', 'Alertas de limite estourado'],
  },
};

const labels = Object.fromEntries(explorerOrder.map((id) => [id, items[id].label])) as Record<ExplorerId, string>;

export function Explorer3D() {
  const [selected, setSelected] = useState<ExplorerId>('piggy');
  const [touched, setTouched] = useState(false);

  // Passeia sozinho pelos objetos até a pessoa interagir.
  useEffect(() => {
    if (touched || isMotionReduced()) return;
    const id = window.setInterval(() => {
      setSelected((cur) => explorerOrder[(explorerOrder.indexOf(cur) + 1) % explorerOrder.length]);
    }, 5500);
    return () => window.clearInterval(id);
  }, [touched]);

  const choose = (id: ExplorerId) => {
    setTouched(true);
    setSelected(id);
  };
  const step = (dir: 1 | -1) => {
    const i = explorerOrder.indexOf(selected);
    choose(explorerOrder[(i + dir + explorerOrder.length) % explorerOrder.length]);
  };

  const info = items[selected];

  return (
    <section id="explorar" className="scroll-mt-24 px-4 py-20 sm:py-28" onPointerDown={() => setTouched(true)}>
      <div className="mx-auto max-w-2xl text-center">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground">
          <MousePointerClick className="h-3.5 w-3.5 text-primary" />
          Interativo
        </p>
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
          Explore o PouPay <span className="text-primary">em 3D</span>
        </h2>
        <p className="mt-4 text-base text-muted-foreground sm:text-lg">Clique nos objetos ou arraste a cena para girar.</p>
      </div>

      <div className="mx-auto mt-10 grid max-w-6xl items-center gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <div className="relative">
          <div
            aria-hidden
            className="absolute inset-x-6 bottom-6 top-10 -z-10 rounded-[2.5rem] bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.14),transparent_70%)]"
          />
          <ExplorerScene
            className="h-[360px] w-full touch-pan-y sm:h-[460px] lg:h-[520px]"
            selected={selected}
            labels={labels}
            onSelect={choose}
          />
          <p className="pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 items-center gap-1.5 text-xs text-muted-foreground [@media(hover:none)]:flex">
            <Hand className="h-3.5 w-3.5" /> Toque num objeto
          </p>
        </div>

        <div className="tech-edge rounded-xl bg-card/85 p-6 shadow-lift ring-1 ring-border/50 backdrop-blur sm:p-8">
          <div role="tablist" aria-label="Objetos da cena" className="flex flex-wrap gap-1.5">
            {explorerOrder.map((id) => (
              <button
                key={id}
                role="tab"
                aria-selected={id === selected}
                onClick={() => choose(id)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-semibold transition-theme',
                  id === selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {items[id].label}
              </button>
            ))}
          </div>

          <div key={selected} role="tabpanel" className="mt-6 animate-rise" aria-live="polite">
            <h3 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{info.title}</h3>
            <p className="mt-3 leading-relaxed text-muted-foreground">{info.text}</p>
            <ul className="mt-5 space-y-2">
              {info.points.map((p) => (
                <li key={p} className="flex items-center gap-2.5 text-sm font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex items-center justify-between gap-3">
            <Link
              href="/register"
              className="btn-sheen inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-theme active:scale-[0.98]"
            >
              Começar grátis <ArrowRight className="h-4 w-4" />
            </Link>
            <div className="flex gap-1.5">
              <button
                onClick={() => step(-1)}
                aria-label="Objeto anterior"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-theme hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => step(1)}
                aria-label="Próximo objeto"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-theme hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
