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
export const YearFlightScene = dynamic(() => import('./year-flight-scene'), { ssr: false });
export const GoalVaultsScene = dynamic(() => import('./goal-vaults-scene'), { ssr: false });
export const CardWalletScene = dynamic(() => import('./card-wallet-scene'), { ssr: false });
export const InvoiceCycleScene = dynamic(() => import('./invoice-cycle-scene'), { ssr: false });
export const LiquidTanksScene = dynamic(() => import('./liquid-tanks-scene'), { ssr: false });
export const BillsOrbitScene = dynamic(() => import('./bills-orbit-scene'), { ssr: false });
export const InvestmentCityScene = dynamic(() => import('./investment-city-scene'), { ssr: false });
export const RetrospectiveScene = dynamic(() => import('./retrospective-scene'), { ssr: false });
export const MonthReliefScene = dynamic(() => import('./month-relief-scene'), { ssr: false });
export const SpendingUniverseScene = dynamic(() => import('./spending-universe-scene'), { ssr: false });

const AuthSceneInner = dynamic(() => import('./auth-scene'), { ssr: false });
const ImmersiveBackgroundInner = dynamic(() => import('./immersive-bg'), { ssr: false });

/** Só vira true no navegador, depois de medir a tela: antes disso nada de 3D é pedido. */
function useMinWidth(px: number) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [px]);
  return matches;
}

/** Fundo vivo das telas internas: no celular fica desligado, para poupar bateria. */
export function ImmersiveBackground() {
  return useMinWidth(768) ? <ImmersiveBackgroundInner /> : null;
}

/** O painel verde do login só existe em telas grandes: no celular nem baixa o 3D. */
export function AuthScene({ className }: { className?: string }) {
  return useMinWidth(1024) ? <AuthSceneInner className={className} /> : null;
}
