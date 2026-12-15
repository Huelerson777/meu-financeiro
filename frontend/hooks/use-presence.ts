'use client';

import { useEffect, useState } from 'react';

/**
 * Mantém um elemento montado durante a animação de saída.
 *
 * `mounted`: renderize enquanto for true. `closing`: true durante a saída;
 * passe como `data-closing` para o CSS (`.popover`, `.drawer-panel`) tocar a
 * animação de fechar. Com "reduzir movimento" desmonta na hora.
 *
 * `exitMs` deve bater com a duração da animação de saída no globals.css.
 */
export function usePresence(open: boolean, exitMs = 150) {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    if (document.documentElement.classList.contains('reduce-motion')) {
      setMounted(false);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(t);
  }, [open, mounted, exitMs]);

  return { mounted: open || mounted, closing: !open && mounted };
}
