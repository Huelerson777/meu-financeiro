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

/** Traços de circuito: linha, curva a 45° e um ponto de solda na ponta. */
function trace(ctx: CanvasRenderingContext2D, points: [number, number][], dot = 6) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  const [x, y] = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(x, y, dot, 0, Math.PI * 2);
  ctx.fill();
}

function coinRing(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.setLineDash([58, 16]);
  ctx.beginPath();
  ctx.arc(256, 256, 176, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function coinSymbol(ctx: CanvasRenderingContext2D, color: string) {
  ctx.fillStyle = color;
  ctx.font = font(800, 176);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R$', 256, 270);
}

/** Face da moeda: aro de ouro com marcações, anel de luz e "R$" no miolo de grafite. */
export function coinFaceTexture() {
  return makeTexture('coin', 512, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#ffe2a0');
    g.addColorStop(0.5, palette.gold);
    g.addColorStop(1, palette.goldDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    // serrilha
    ctx.strokeStyle = 'rgba(80, 52, 10, 0.55)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 224, 256 + Math.sin(a) * 224);
      ctx.lineTo(256 + Math.cos(a) * 244, 256 + Math.sin(a) * 244);
      ctx.stroke();
    }
    ctx.fillStyle = palette.graphite;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.fill();
    coinRing(ctx, palette.emeraldLight);
    coinSymbol(ctx, '#f6cf78');
  });
}

/** O que acende na moeda (o resto fica preto = apagado). */
export function coinGlowTexture() {
  return makeTexture('coin-glow', 512, 512, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
    coinRing(ctx, palette.emeraldLight);
    coinSymbol(ctx, '#8a6420');
  });
}

const cardTraces: [number, number][][] = [
  [[1024, 96], [860, 96], [800, 156], [640, 156]],
  [[1024, 136], [880, 136], [820, 196], [700, 196]],
  [[1024, 176], [900, 176], [800, 276], [560, 276]],
  [[1024, 330], [940, 330], [900, 370], [760, 370]],
  [[560, 646], [560, 610], [610, 560], [700, 560]],
  [[220, 282], [330, 282], [372, 324], [470, 324]],
];

function drawTraces(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  cardTraces.forEach((t) => trace(ctx, t));
}

/** Frente do cartão: grafite com trilhas de circuito, marca PouPay e número mascarado. */
export function useCardFrontTexture() {
  return useMemo(
    () =>
      makeTexture('card-front', 1024, 646, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 1024, 646);
        g.addColorStop(0, '#1c5c49');
        g.addColorStop(0.45, '#103a2e');
        g.addColorStop(1, palette.graphiteDeep);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1024, 646);

        // pontinhos de grade
        ctx.fillStyle = 'rgba(159, 231, 200, 0.10)';
        for (let x = 32; x < 1024; x += 32) for (let y = 32; y < 646; y += 32) ctx.fillRect(x, y, 2, 2);

        drawTraces(ctx, 'rgba(62, 204, 152, 0.55)');

        ctx.fillStyle = palette.paper;
        ctx.textBaseline = 'alphabetic';
        ctx.font = font(800, 68);
        ctx.fillText('PouPay', 80, 136);

        ctx.font = font(600, 48);
        ctx.fillStyle = 'rgba(247, 244, 238, 0.92)';
        ctx.fillText('••••  ••••  ••••  2048', 80, 470);

        ctx.font = font(500, 30);
        ctx.fillStyle = 'rgba(247, 244, 238, 0.65)';
        ctx.fillText('fecha dia 10 · vence dia 17', 80, 560);

        // "bandeira": dois anéis entrelaçados
        ctx.lineWidth = 9;
        ctx.strokeStyle = palette.gold;
        ctx.beginPath();
        ctx.arc(850, 540, 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = palette.emeraldLight;
        ctx.beginPath();
        ctx.arc(908, 540, 46, 0, Math.PI * 2);
        ctx.stroke();
      }, 36),
    [],
  );
}

/** O que acende na frente do cartão: só as trilhas e um dos anéis. */
export function useCardGlowTexture() {
  return useMemo(
    () =>
      makeTexture('card-glow', 1024, 646, (ctx) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 1024, 646);
        drawTraces(ctx, palette.emeraldLight);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(908, 540, 46, 0, Math.PI * 2);
        ctx.stroke();
      }),
    [],
  );
}

/** Verso do cartão: tarja magnética e assinatura. */
export function useCardBackTexture() {
  return useMemo(
    () =>
      makeTexture('card-back', 1024, 646, (ctx) => {
        ctx.fillStyle = palette.graphite;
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
