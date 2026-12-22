'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

/**
 * Modal único do app. Todos os diálogos passam por aqui para ter o mesmo
 * comportamento:
 *
 * - Portal no <body>: fica fora da página, então nenhum transform/filter de
 *   um ancestral (animação de entrada da tela, tilt de card) consegue
 *   prender o `position: fixed` dentro do conteúdo.
 * - Pilha: com modais abertos um sobre o outro (fatura → pagar → confirmar),
 *   Esc e o foco do teclado só valem para o do topo.
 * - Foco: ao abrir vai para dentro (respeitando `autoFocus`), Tab circula só
 *   dentro do modal e, ao fechar, volta para o elemento que o abriu.
 * - Rótulo acessível: usa `label` ou, sem ele, o primeiro título (h1–h3).
 * - Animação de entrada e de saída (folha que sobe da base no celular).
 *
 * Fechar com animação: o X (`ModalCloseButton`), Esc, clique no fundo (se
 * `closeOnBackdrop`) e qualquer botão com o atributo `data-modal-close`
 * (ex.: "Cancelar"). Fechar pelo pai (ex.: depois de salvar) desmonta na hora.
 * Todos esses caminhos passam por `confirmClose`, se houver: é onde um
 * formulário pergunta antes de descartar o que foi digitado.
 */

const EXIT_MS = 180;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Pilha dos modais abertos (ids), do mais antigo ao do topo.
const stack: string[] = [];

interface ModalContextValue {
  close: () => void;
}
const ModalContext = createContext<ModalContextValue | null>(null);

/** Fecha o modal atual com a animação de saída. */
export function useModalClose() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModalClose fora de <Modal>');
  return ctx.close;
}

interface ModalProps {
  onClose: () => void;
  children: React.ReactNode;
  /** Classes do painel: largura máxima, padding e layout interno. */
  className?: string;
  /** Rótulo acessível quando o modal não tem um título visível. */
  label?: string;
  role?: 'dialog' | 'alertdialog';
  /** Fecha ao clicar fora do painel. Desligado por padrão em formulários. */
  closeOnBackdrop?: boolean;
  /** Chamado antes de fechar; devolver `false` mantém o modal aberto. */
  confirmClose?: () => boolean | Promise<boolean>;
  /** Classes extras do fundo escurecido. */
  overlayClassName?: string;
}

export function Modal({
  onClose,
  children,
  className,
  label,
  role = 'dialog',
  closeOnBackdrop = false,
  confirmClose,
  overlayClassName,
}: ModalProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [depth] = useState(() => stack.length);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const confirmCloseRef = useRef(confirmClose);
  confirmCloseRef.current = confirmClose;
  const closingRef = useRef(false);

  const close = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (confirmCloseRef.current && !(await confirmCloseRef.current())) {
      closingRef.current = false;
      return;
    }
    setClosing(true);
    window.setTimeout(() => onCloseRef.current(), EXIT_MS);
  }, []);

  // Guarda quem tinha o foco antes do painel existir (um `autoFocus` lá
  // dentro rouba o foco já na montagem do portal).
  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setMounted(true);
  }, []);

  // Pilha, foco inicial e devolução do foco ao fechar.
  useEffect(() => {
    if (!mounted) return;
    stack.push(id);
    const previouslyFocused = openerRef.current;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    return () => {
      const i = stack.lastIndexOf(id);
      if (i >= 0) stack.splice(i, 1);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, [mounted, id]);

  // Rótulo pelo primeiro título, quando não veio `label`.
  useEffect(() => {
    const panel = panelRef.current;
    if (!mounted || !panel || label) return;
    const heading = panel.querySelector<HTMLElement>('h1, h2, h3');
    if (!heading) return;
    if (!heading.id) heading.id = `${id}-title`;
    panel.setAttribute('aria-labelledby', heading.id);
  }, [mounted, id, label]);

  // Esc e Tab valem só para o modal do topo. Escuta em `window` (depois dos
  // listeners de `document`): um menu aberto dentro do modal que trate o Esc
  // chama preventDefault e o modal não fecha junto.
  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0,
      );
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mounted, id, close]);

  if (!mounted) return null;

  return createPortal(
    <ModalContext.Provider value={{ close }}>
      <div
        data-closing={closing || undefined}
        style={{ zIndex: 50 + depth * 10 }}
        className={cn(
          'modal-overlay fixed inset-0 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4',
          overlayClassName,
        )}
        onMouseDown={(e) => {
          if (closeOnBackdrop && e.target === e.currentTarget) close();
        }}
      >
        <div
          ref={panelRef}
          role={role}
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          data-closing={closing || undefined}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('[data-modal-close]')) close();
          }}
          className={cn(
            'modal-panel relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[1.75rem] border border-border bg-card text-card-foreground shadow-xl outline-none sm:max-h-[90vh] sm:rounded-[1.75rem]',
            className,
          )}
        >
          {children}
        </div>
      </div>
    </ModalContext.Provider>,
    document.body,
  );
}

/** Botão X padrão (área de toque de 44px, sem empurrar o layout do cabeçalho). */
export function ModalCloseButton({ className, label = 'Fechar' }: { className?: string; label?: string }) {
  const close = useModalClose();
  return (
    <button
      type="button"
      onClick={close}
      aria-label={label}
      className={cn(
        '-my-2.5 -mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-theme hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        className,
      )}
    >
      <X className="h-5 w-5" />
    </button>
  );
}
