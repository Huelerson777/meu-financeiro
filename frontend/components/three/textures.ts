'use client';

import { useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { palette } from './palette';

/*
 * Texturas desenhadas num <canvas> na hora — nada de imagem ou fonte baixada
 * de CDN. Cada hook devolve uma textura memorizada para o componente.
 */

// As mesmas texturas servem para todas as moedas/cartões da página: uma cópia só.
const cache = new Map<string, CanvasTexture>();

function makeTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  cornerRadius = 0,
) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (cornerRadius) {
      // cantos arredondados transparentes, acompanhando a borda do objeto
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, cornerRadius);
      ctx.clip();
    }
    draw(ctx);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}

const font = (weight: number, size: number) =>
  `${weight} ${size}px "Bricolage Grotesque", "Figtree", system-ui, sans-serif`;

/** Face da moeda: anel em relevo e "R$" no centro. */
export function useCoinFaceTexture() {
  return useMemo(
    () =>
      makeTexture('coin', 256, 256, (ctx) => {
        const g = ctx.createRadialGradient(100, 90, 10, 128, 128, 128);
        g.addColorStop(0, '#f6d78a');
        g.addColorStop(0.6, palette.gold);
        g.addColorStop(1, palette.goldDeep);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = 'rgba(120, 80, 20, 0.55)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(128, 128, 104, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(110, 72, 16, 0.85)';
        ctx.font = font(800, 92);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('R$', 128, 136);
      }),
    [],
  );
}

/** Frente do cartão: chip, marca PouPay e número mascarado. */
export function useCardFrontTexture() {
  return useMemo(
    () =>
      makeTexture('card-front', 1024, 646, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 1024, 646);
        g.addColorStop(0, '#147a5c');
        g.addColorStop(0.55, palette.emerald);
        g.addColorStop(1, palette.emeraldDeep);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1024, 646);

        // brilho diagonal
        const shine = ctx.createLinearGradient(0, 0, 1024, 400);
        shine.addColorStop(0, 'rgba(255,255,255,0.0)');
        shine.addColorStop(0.45, 'rgba(255,255,255,0.10)');
        shine.addColorStop(0.55, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = shine;
        ctx.fillRect(0, 0, 1024, 646);

        // círculos decorativos
        ctx.strokeStyle = 'rgba(159, 231, 200, 0.18)';
        ctx.lineWidth = 3;
        for (const r of [220, 300, 380]) {
          ctx.beginPath();
          ctx.arc(1024, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // chip
        const chip = ctx.createLinearGradient(80, 230, 220, 330);
        chip.addColorStop(0, '#f3d48a');
        chip.addColorStop(1, palette.goldDeep);
        ctx.fillStyle = chip;
        ctx.beginPath();
        ctx.roundRect(80, 230, 140, 104, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 60, 10, 0.45)';
        ctx.lineWidth = 3;
        for (const y of [264, 300]) {
          ctx.beginPath();
          ctx.moveTo(80, y);
          ctx.lineTo(220, y);
          ctx.stroke();
        }

        ctx.fillStyle = palette.paper;
        ctx.textBaseline = 'alphabetic';
        ctx.font = font(800, 64);
        ctx.fillText('PouPay', 80, 130);

        ctx.font = font(600, 48);
        ctx.fillStyle = 'rgba(247, 244, 238, 0.9)';
        ctx.fillText('••••  ••••  ••••  2048', 80, 470);

        ctx.font = font(500, 30);
        ctx.fillStyle = 'rgba(247, 244, 238, 0.65)';
        ctx.fillText('fecha dia 10 · vence dia 17', 80, 560);

        // "bandeira": dois círculos sobrepostos
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = palette.gold;
        ctx.beginPath();
        ctx.arc(850, 540, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = palette.emeraldLight;
        ctx.beginPath();
        ctx.arc(915, 540, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }, 36),
    [],
  );
}

/** Verso do cartão: tarja magnética e assinatura. */
export function useCardBackTexture() {
  return useMemo(
    () =>
      makeTexture('card-back', 1024, 646, (ctx) => {
        ctx.fillStyle = palette.emeraldDeep;
        ctx.fillRect(0, 0, 1024, 646);
        ctx.fillStyle = '#0a0f0d';
        ctx.fillRect(0, 80, 1024, 120);
        ctx.fillStyle = palette.paper;
        ctx.fillRect(80, 260, 620, 80);
        ctx.fillStyle = palette.ink;
        ctx.font = font(600, 40);
        ctx.fillText('123', 730, 314);
        ctx.fillStyle = 'rgba(247, 244, 238, 0.6)';
        ctx.font = font(500, 30);
        ctx.fillText('Só leitura · o PouPay nunca move seu dinheiro', 80, 520);
      }, 36),
    [],
  );
}
