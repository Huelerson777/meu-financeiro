'use client';

import { useEffect, useRef } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';

/** Posição do mouse na janela, de -1 a 1. No toque fica parado no meio. */
export function useMouse() {
  const mouse = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') mouse.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      document.body.style.cursor = '';
    };
  }, []);
  return mouse;
}

/** Objeto clicável: cursor de mão e destaque enquanto o mouse está em cima. */
export function pickable(onPick: () => void, onHover: (over: boolean) => void) {
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onPick();
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      onHover(false);
      document.body.style.cursor = '';
    },
  };
}

/** Com as animações pausadas a cena só desenha quando pedem: pede a cada mudança. */
export function useRedrawOn(...deps: unknown[]) {
  const invalidate = useThree((s) => s.invalidate);
  const size = useThree((s) => s.size);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => invalidate(), [invalidate, size, ...deps]);
}

/** Quanto andar em direção ao alvo neste quadro (1 = chega já, com animações pausadas). */
export const easing = (dt: number, speed: number, still: boolean) => (still ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * speed));
