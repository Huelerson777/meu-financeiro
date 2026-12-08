'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

/*
 * Pontos de entrada das cenas 3D. O three.js só é baixado no navegador e
 * depois do resto da página — o HTML do servidor e o primeiro desenho não
 * esperam por ele.
 */

export const HeroScene = dynamic(() => import('./hero-scene'), { ssr: false });
export const ExplorerScene = dynamic(() => import('./explorer-scene'), { ssr: false });
export const DataScene = dynamic(() => import('./data-scene'), { ssr: false });
export const YearlyRibbons = dynamic(() => import('./yearly-ribbons'), { ssr: false });
export const PageScene = dynamic(() => import('./page-scene'), { ssr: false });
export const ImmersiveBackground = dynamic(() => import('./immersive-bg'), { ssr: false });

const AuthSceneInner = dynamic(() => import('./auth-scene'), { ssr: false });

/** O painel verde do login só existe em telas grandes: no celular nem baixa o 3D. */
export function AuthScene({ className }: { className?: string }) {
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setLarge(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return large ? <AuthSceneInner className={className} /> : null;
}
