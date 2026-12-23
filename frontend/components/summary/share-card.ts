import { formatCurrencyRound } from '@/utils/currency';
import type { Retrospective } from '@/utils/retrospective';

/*
 * A imagem da retrospectiva para compartilhar. É desenhada no próprio
 * aparelho: nenhum número sai daqui sem a pessoa mandar.
 */

export const CARD_W = 1080;
export const CARD_H = 1350;

const INK = '#f2f7f4';
const SOFT = '#9db5ab';
const GREEN = '#3ecc98';
const GOLD = '#f0c465';
const CORAL = '#ff8f78';

export function drawShareCard(canvas: HTMLCanvasElement, retro: Retrospective, showValues: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const css = getComputedStyle(document.body);
  const display = `${css.getPropertyValue('--font-display') || 'sans-serif'}, sans-serif`;
  const body = `${css.getPropertyValue('--font-body') || 'sans-serif'}, sans-serif`;
  const text = (value: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = 'left', max?: number) => {
    ctx.font = font;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  };

  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#0e3b2e');
  bg.addColorStop(0.45, '#081813');
  bg.addColorStop(1, '#050d0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const glow = ctx.createRadialGradient(860, 260, 0, 860, 260, 620);
  glow.addColorStop(0, 'rgba(62,204,152,0.34)');
  glow.addColorStop(1, 'rgba(62,204,152,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = 'rgba(159,231,200,0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 72; i < CARD_W; i += 72) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, CARD_H);
  }
  for (let i = 72; i < CARD_H; i += 72) {
    ctx.moveTo(0, i);
    ctx.lineTo(CARD_W, i);
  }
  ctx.stroke();

  const L = 84;
  const R = CARD_W - 84;
  text('Meu ano no PouPay', L, 140, `600 38px ${body}`, SOFT);
  text(String(retro.year), L - 6, 330, `800 210px ${display}`, INK);

  // o número principal
  const big = retro.savedPct !== null ? `${retro.savedPct}%` : `${retro.positive} de ${retro.counted}`;
  const caption = retro.savedPct !== null ? 'do que entrou ficou comigo' : retro.counted === 1 ? 'mês em que sobrou dinheiro' : 'meses em que sobrou dinheiro';
  text(big, L, 520, `800 120px ${display}`, GOLD);
  text(caption, L, 580, `500 38px ${body}`, INK);

  // a sobra de cada mês
  const max = Math.max(1, ...retro.months.map((m) => Math.abs(m ?? 0)));
  const down = Math.max(0, ...retro.months.map((m) => -(m ?? 0))) / max;
  const area = 210;
  const unit = area / (1 + down);
  const base = 650 + unit;
  const step = (R - L) / 12;
  retro.months.forEach((m, i) => {
    const h = m === null || m === 0 ? 5 : Math.max(8, (Math.abs(m) / max) * unit);
    ctx.fillStyle = m === null ? 'rgba(159,231,200,0.2)' : m < 0 ? CORAL : retro.best?.month === i ? GOLD : GREEN;
    ctx.beginPath();
    ctx.roundRect(L + i * step + 7, m !== null && m < 0 ? base : base - h, step - 14, h, 10);
    ctx.fill();
    text('JFMAMJJASOND'[i], L + i * step + step / 2, 650 + area + 50, `600 28px ${body}`, SOFT, 'center');
  });

  // para onde foi
  let y = 1000;
  if (retro.categories.length > 0) {
    text('Para onde mais foi', L, y, `600 34px ${body}`, SOFT);
    retro.categories.filter((c) => c.key !== 'outras').slice(0, 3).forEach((c) => {
      y += 62;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(L + 12, y - 13, 12, 0, Math.PI * 2);
      ctx.fill();
      text(c.name, L + 44, y, `700 42px ${display}`, INK, 'left', 640);
      text(`${Math.max(1, Math.round(c.share * 100))}%`, R, y, `700 42px ${display}`, INK, 'right');
    });
  }

  if (showValues) {
    text(`Entrou ${formatCurrencyRound(retro.income)}`, R, 470, `700 36px ${display}`, GREEN, 'right');
    text(`Saiu ${formatCurrencyRound(retro.expense)}`, R, 525, `700 36px ${display}`, CORAL, 'right');
    text(`${retro.left < 0 ? 'Faltou' : 'Sobrou'} ${formatCurrencyRound(Math.abs(retro.left))}`, R, 580, `700 36px ${display}`, INK, 'right');
  }
  text('usepoupay.com.br', L, CARD_H - 64, `600 32px ${body}`, SOFT);
}
