import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
 * Preferência de movimento das animações 3D:
 *  - 'auto'    → segue o sistema ("reduzir movimento" / animações do Windows desligadas = parado)
 *  - 'full'    → movimento completo mesmo com o sistema pedindo menos
 *  - 'reduced' → tudo parado
 * Fica no navegador. Muita máquina Windows vem com "Mostrar animações" desligado
 * e o usuário nem sabe — por isso a opção no menu do usuário.
 */
export type MotionMode = 'auto' | 'full' | 'reduced';

interface MotionState {
  mode: MotionMode;
  setMode: (mode: MotionMode) => void;
}

export const useMotionStore = create<MotionState>()(
  persist(
    (set) => ({
      mode: 'auto',
      setMode: (mode) => set({ mode }),
    }),
    { name: 'poupay:motion' },
  ),
);

export function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** true quando as animações devem ficar paradas (preferência do app + sistema). */
export function useReducedMotion() {
  const mode = useMotionStore((s) => s.mode);
  const system = useSystemReducedMotion();
  return mode === 'reduced' || (mode === 'auto' && system);
}

/** Mesma regra, fora do React (para quem lê uma vez). */
export function isMotionReduced() {
  const { mode } = useMotionStore.getState();
  if (mode !== 'auto') return mode === 'reduced';
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Espelha a regra numa classe do <html> (.reduce-motion) para o CSS. */
export function MotionClassSync() {
  const reduced = useReducedMotion();
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }, [reduced]);
  return null;
}
