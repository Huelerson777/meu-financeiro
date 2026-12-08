/*
 * Sem 'use client' de propósito: o layout raiz (server component) lê esta
 * string e a injeta num <script> que roda antes do React hidratar.
 */

export const MOTION_STORAGE_KEY = 'poupay:motion';

/**
 * Põe .reduce-motion no <html> já no primeiro desenho, com a mesma regra de
 * useReducedMotion (stores/motion-store.ts). Sem isso, quem pausou as
 * animações veria a entrada da tela animar uma vez a cada carregamento.
 */
export const motionBootScript = `try{var s=JSON.parse(localStorage.getItem('${MOTION_STORAGE_KEY}')||'null');var m=(s&&s.state&&s.state.mode)||'full';if(m==='reduced'||(m==='auto'&&matchMedia('(prefers-reduced-motion: reduce)').matches))document.documentElement.classList.add('reduce-motion')}catch(e){}`;
