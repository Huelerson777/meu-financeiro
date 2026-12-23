'use client';

import { useEffect } from 'react';
import { useReducedMotion } from '@/stores/motion-store';

/*
 * Inclinação 3D dos cards ([data-tilt]) seguindo o mouse, com um reflexo de
 * luz. Um único ouvinte para a página toda (delegação de eventos).
 *
 * Cuidado importante: os modais do app são `fixed` DENTRO dos cards. Um card
 * com `transform` vira referência de posição pra eles e o modal sairia do
 * lugar. Por isso a inclinação só existe enquanto a classe `is-tilting` está
 * presente, é desligada no clique (que é o que abre modal) e não liga em card
 * que tenha algo `fixed` aberto dentro.
 */

const MAX_DEG = 3.5;

export function TiltController() {
  const reduced = useReducedMotion();
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!fine.matches || reduced) return;

    let current: HTMLElement | null = null;
    let raf = 0;

    const clear = (el: HTMLElement | null, instant = false) => {
      if (!el) return;
      // sem o mouse, o foco de luz da borda (globals.css) sai do card
      el.style.removeProperty('--glare-x');
      el.style.removeProperty('--glare-y');
      if (instant) {
        el.style.transition = 'none';
        el.classList.remove('is-tilting');
        void el.offsetWidth; // aplica sem animar
        el.style.transition = '';
      } else {
        el.classList.remove('is-tilting');
      }
    };

    // rolando a página os cards ficam retos: inclinar no meio do caminho treme
    let scrolledAt = -Infinity;
    const onScroll = () => {
      scrolledAt = performance.now();
      cancelAnimationFrame(raf);
      clear(current);
      current = null;
    };

    const onMove = (e: PointerEvent) => {
      if (performance.now() - scrolledAt < 150) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tilt]') ?? null;
      if (el !== current) {
        clear(current);
        current = el;
      }
      if (!el || el.dataset.tiltOff === '1' || el.querySelector('.fixed')) {
        if (el) clear(el, true);
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--tilt-x', `${((0.5 - py) * MAX_DEG * 2).toFixed(2)}deg`);
        el.style.setProperty('--tilt-y', `${((px - 0.5) * MAX_DEG * 2).toFixed(2)}deg`);
        el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
        el.classList.add('is-tilting');
      });
    };

    // clique = talvez um modal abrindo: desliga na hora e só volta quando o mouse sair do card
    const onDown = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tilt]');
      if (!el) return;
      el.dataset.tiltOff = '1';
      clear(el, true);
    };
    const onOut = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tilt]');
      if (!el || el.contains(e.relatedTarget as Node | null)) return;
      delete el.dataset.tiltOff;
      clear(el);
      if (current === el) current = null;
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('pointerout', onOut);
      clear(current, true);
    };
  }, [reduced]);
  return null;
}
