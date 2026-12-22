'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/cn';

/*
 * Menu suspenso que abre para o LADO do menu lateral. Fica num portal no
 * <body> com posição fixa — o menu lateral rola (overflow) e cortaria um
 * painel absoluto. Abre com hover (mouse), clique ou seta → ; fecha com Esc,
 * clique fora ou ao escolher um item. Entra girando como uma porta (eixo Y).
 */

type Props = {
  renderTrigger: (props: {
    ref: React.Ref<HTMLButtonElement>;
    'aria-expanded': boolean;
    'aria-haspopup': 'menu';
    'aria-controls': string;
    onClick: () => void;
    onKeyDown: (e: React.KeyboardEvent) => void;
  }, open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
};

const focusables = (root: HTMLElement | null) => Array.from(root?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []);

export function SideFlyout({ renderTrigger, children, width = 300 }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // Abriu só de passar o mouse: o clique que vem logo depois mantém aberto, em
  // vez de fechar o que a pessoa acabou de pedir. O clique seguinte fecha.
  const byHover = useRef(false);
  const id = useId();

  useEffect(() => setMounted(true), []);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const h = panel.current?.offsetHeight ?? 320;
    setPos({ left: r.right + 10, top: Math.max(8, Math.min(r.top - 10, window.innerHeight - h - 8)) });
  }, []);

  const show = useCallback(() => {
    window.clearTimeout(timer.current);
    place();
    setOpen(true);
    requestAnimationFrame(place); // reposiciona já sabendo a altura do painel
  }, [place]);
  const hide = useCallback((delay = 0) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), delay);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault(); // o Modal em volta (se houver) não fecha junto
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const onScroll = () => place();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open, place]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const mouse = (fn: () => void) => (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') fn();
  };

  const move = (dir: 1 | -1) => {
    const items = focusables(panel.current);
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + dir + items.length) % items.length]?.focus();
  };

  const close = () => setOpen(false);

  const hoverShow = () => {
    if (!open) byHover.current = true;
    show();
  };
  const toggle = () => {
    const keep = byHover.current;
    byHover.current = false;
    if (open && !keep) setOpen(false);
    else show();
  };

  return (
    <div onPointerEnter={mouse(hoverShow)} onPointerLeave={mouse(() => hide(180))}>
      {renderTrigger(
        {
          ref: trigger,
          'aria-expanded': open,
          'aria-haspopup': 'menu',
          'aria-controls': id,
          onClick: toggle,
          onKeyDown: (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              e.preventDefault();
              show();
              requestAnimationFrame(() => focusables(panel.current)[0]?.focus());
            }
          },
        },
        open,
      )}
      {mounted &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="menu"
            onPointerEnter={mouse(show)}
            onPointerLeave={mouse(() => hide(180))}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                move(1);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                move(-1);
              } else if (e.key === 'ArrowLeft') {
                setOpen(false);
                trigger.current?.focus();
              }
            }}
            style={{
              top: pos.top,
              left: pos.left,
              width,
              transform: open ? 'perspective(1000px) rotateY(0deg) translateX(0) scale(1)' : 'perspective(1000px) rotateY(-16deg) translateX(-10px) scale(0.96)',
            }}
            className={cn(
              'fixed z-[60] origin-left rounded-2xl border border-border/70 bg-card/[0.97] p-2 shadow-lift backdrop-blur-xl',
              'transition-[opacity,transform,visibility] duration-300 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] [.reduce-motion_&]:transition-none',
              open ? 'visible opacity-100' : 'invisible opacity-0',
            )}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </div>
  );
}
