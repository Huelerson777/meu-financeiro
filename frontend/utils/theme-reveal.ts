import { flushSync } from 'react-dom';
import { isMotionReduced } from '@/stores/motion-store';

/**
 * Troca o tema com uma onda de luz que se abre a partir de quem a pediu (o
 * botão). Sem suporte do navegador, ou com as animações pausadas, troca direto.
 * O desenho da onda fica em globals.css (::view-transition-new).
 */
export function revealTheme(apply: () => void, from?: Element | null) {
  if (typeof document.startViewTransition !== 'function' || isMotionReduced()) {
    apply();
    return;
  }
  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r ? r.top + r.height / 2 : 0;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  const root = document.documentElement;
  root.style.setProperty('--reveal-x', `${x}px`);
  root.style.setProperty('--reveal-y', `${y}px`);
  root.style.setProperty('--reveal-reach', `${reach + 120}px`);
  root.dataset.revealTheme = '';
  const transition = document.startViewTransition(() => flushSync(apply));
  // Uma segunda troca no meio da primeira a cancela: não é erro.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => delete root.dataset.revealTheme);
}
