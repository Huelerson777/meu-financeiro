'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/utils/cn';

/*
 * Menu suspenso do PouPay. O painel "desce" girando levemente no eixo X
 * (perspectiva 3D), com vidro fosco por trás. Abre por clique, toque ou —
 * em quem tem mouse — passando o mouse; fecha com Esc, clique fora ou ao
 * escolher um item. Setas ↑/↓ andam pelos itens.
 */

type TriggerProps = {
  'aria-expanded': boolean;
  'aria-haspopup': 'menu';
  'aria-controls': string;
  onClick: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  ref: React.Ref<HTMLButtonElement>;
};

type FloatingMenuProps = {
  renderTrigger: (props: TriggerProps, open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'center' | 'end';
  openOnHover?: boolean;
  className?: string;
  panelClassName?: string;
};

const focusables = (root: HTMLElement | null) =>
  Array.from(root?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []);

export function FloatingMenu({ renderTrigger, children, align = 'start', openOnHover, className, panelClassName }: FloatingMenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  // Abriu só de passar o mouse: o clique que vem logo depois mantém aberto, em
  // vez de fechar o que a pessoa acabou de pedir. O clique seguinte fecha.
  const byHover = useRef(false);
  const id = useId();

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault(); // o Modal em volta (se houver) não fecha junto
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const hoverOpen = (e: React.PointerEvent) => {
    if (!openOnHover || e.pointerType !== 'mouse') return;
    window.clearTimeout(closeTimer.current);
    if (!open) byHover.current = true;
    setOpen(true);
  };
  const hoverClose = (e: React.PointerEvent) => {
    if (!openOnHover || e.pointerType !== 'mouse') return;
    closeTimer.current = window.setTimeout(() => setOpen(false), 160);
  };

  const toggle = () => {
    const keep = byHover.current;
    byHover.current = false;
    setOpen(!open || keep);
  };

  const moveFocus = (dir: 1 | -1) => {
    const items = focusables(panel.current);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + dir + items.length) % items.length]?.focus();
  };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => focusables(panel.current)[0]?.focus());
    }
  };

  const onPanelKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
    } else if (e.key === 'Tab' && !panel.current?.contains(document.activeElement)) {
      setOpen(false);
    }
  };

  return (
    <div ref={wrap} className={cn('relative', className)} onPointerEnter={hoverOpen} onPointerLeave={hoverClose}>
      {renderTrigger(
        {
          'aria-expanded': open,
          'aria-haspopup': 'menu',
          'aria-controls': id,
          onClick: toggle,
          onKeyDown: onTriggerKey,
          ref: trigger,
        },
        open,
      )}
      {/* "ponte" invisível entre o gatilho e o painel, pro hover não cair no vão */}
      <div aria-hidden className={cn('absolute inset-x-0 top-full h-3', !open && 'hidden')} />
      <div
        ref={panel}
        id={id}
        role="menu"
        onKeyDown={onPanelKey}
        style={{
          transform:
            (align === 'center' ? 'translateX(-50%) ' : '') +
            (open ? 'perspective(900px) rotateX(0deg) translateY(0) scale(1)' : 'perspective(900px) rotateX(-14deg) translateY(-6px) scale(0.97)'),
        }}
        className={cn(
          'absolute top-[calc(100%+0.6rem)] z-50 origin-top rounded-2xl border border-border/70 bg-card/[0.97] p-2 shadow-lift backdrop-blur-xl',
          'transition-[opacity,transform,visibility] duration-300 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] [.reduce-motion_&]:transition-none',
          'before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-primary/40 before:to-transparent',
          align === 'start' && 'left-0',
          align === 'end' && 'right-0',
          align === 'center' && 'left-1/2',
          open ? 'visible opacity-100' : 'invisible opacity-0',
          panelClassName,
        )}
      >
        {children(close)}
      </div>
    </div>
  );
}

type MenuItemProps = {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  href?: string;
  onSelect?: () => void;
  tone?: 'default' | 'danger';
  className?: string;
};

/** Item do menu: ícone num ladrilho, título e descrição opcional. */
export function MenuItem({ icon: Icon, title, description, href, onSelect, tone = 'default', className }: MenuItemProps) {
  const body = (
    <>
      {Icon && (
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-[-4deg]',
            tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-primary/10 text-primary',
          )}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      )}
      <span className="min-w-0 text-left">
        <span className={cn('block text-sm font-semibold', tone === 'danger' ? 'text-danger' : 'text-foreground')}>{title}</span>
        {description && <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{description}</span>}
      </span>
    </>
  );
  const cls = cn(
    'group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 outline-none transition-theme hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-primary/40',
    className,
  );
  if (href) {
    const internal = href.startsWith('/') || href.startsWith('#');
    return internal ? (
      <Link role="menuitem" href={href} onClick={onSelect} className={cls}>
        {body}
      </Link>
    ) : (
      <a role="menuitem" href={href} onClick={onSelect} className={cls}>
        {body}
      </a>
    );
  }
  return (
    <button role="menuitem" type="button" onClick={onSelect} className={cls}>
      {body}
    </button>
  );
}
