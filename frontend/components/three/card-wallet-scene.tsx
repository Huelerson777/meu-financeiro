'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, ExtrudeGeometry, MathUtils, ShaderMaterial, Shape, SRGBColorSpace, type Group } from 'three';
import { palette } from './palette';
import { easing, pickable, useMouse, useRedrawOn } from './rig';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase, TechMaterial } from './tech';

/*
 * A carteira: cada cartão cadastrado vira um cartão de verdade, na cor dele. O
 * limite usado enche o cartão como um líquido. Clicar no da frente vira.
 */

export interface WalletCard {
  id: string;
  name: string;
  color: string;
  /** Logo enviado pela pessoa (data URL), se houver. */
  logo: string | null;
  /** Limite usado, de 0 a 1. */
  used: number;
  /** Linhas do verso: a primeira é a de destaque. */
  back: { label: string; value: string }[];
}

const W = 3.24;
const H = 2.04;
const TEX_W = 1024;
const TEX_H = Math.round((TEX_W * H) / W);
const RADIUS = 0.15;
const DEPTH = 0.05;
const DANGER = '#ff6a50';

let bodyGeometry: ExtrudeGeometry | undefined;
function body() {
  if (bodyGeometry) return bodyGeometry;
  const x = W / 2;
  const y = H / 2;
  const r = RADIUS;
  const s = new Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  bodyGeometry = new ExtrudeGeometry(s, { depth: DEPTH, bevelEnabled: false, curveSegments: 10 });
  bodyGeometry.translate(0, 0, -DEPTH / 2);
  return bodyGeometry;
}

function canvasOf(draw: (ctx: CanvasRenderingContext2D, display: string, text: string) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const css = getComputedStyle(document.body);
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, `${css.getPropertyValue('--font-display') || 'sans-serif'}, sans-serif`, `${css.getPropertyValue('--font-body') || 'sans-serif'}, sans-serif`);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Fundo na cor do cartão, sempre escuro o bastante para o texto branco. */
function paint(ctx: CanvasRenderingContext2D, color: string, back: boolean) {
  const base = new Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl, SRGBColorSpace);
  const shade = (l: number) => `#${new Color().setHSL(hsl.h, Math.min(0.75, hsl.s), l, SRGBColorSpace).getHexString()}`;
  const g = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  g.addColorStop(0, shade(back ? 0.2 : Math.min(0.42, Math.max(0.24, hsl.l * 0.72))));
  g.addColorStop(0.55, shade(back ? 0.13 : 0.2));
  g.addColorStop(1, shade(0.09));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  // trilhas de circuito, iguais às do cartão da casa
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 3;
  const lines: [number, number][][] = [
    [[1024, 250], [900, 250], [830, 320], [560, 320]],
    [[1024, 290], [920, 290], [850, 360], [690, 360]],
    [[1024, 470], [930, 470], [880, 520], [740, 520]],
    [[520, TEX_H], [520, 600], [570, 550], [660, 550]],
  ];
  lines.forEach((l) => {
    ctx.beginPath();
    l.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    const [x, y] = l[l.length - 1];
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Corta o texto que passaria da largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function frontTexture(card: WalletCard, onReady: () => void) {
  const texture = canvasOf((ctx, display, text) => {
    paint(ctx, card.color, false);
    // chip
    const chip = ctx.createLinearGradient(80, 210, 210, 310);
    chip.addColorStop(0, '#f6d78a');
    chip.addColorStop(1, palette.goldDeep);
    ctx.fillStyle = chip;
    ctx.beginPath();
    ctx.roundRect(80, 214, 128, 98, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,38,6,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(80, 263);
    ctx.lineTo(208, 263);
    ctx.moveTo(122, 214);
    ctx.lineTo(122, 312);
    ctx.moveTo(166, 214);
    ctx.lineTo(166, 312);
    ctx.stroke();
    // aproximação
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    [22, 40, 58].forEach((r) => {
      ctx.beginPath();
      ctx.arc(238, 263, r, -0.75, 0.75);
      ctx.stroke();
    });
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 76px ${display}`;
    ctx.fillText(fit(ctx, card.name, card.logo ? 700 : 860), 80, 142);
    ctx.font = `700 60px ${display}`;
    ctx.fillText(`${Math.round(card.used * 100)}%`, 80, 566);
    const w = ctx.measureText(`${Math.round(card.used * 100)}%`).width;
    ctx.font = `500 34px ${text}`;
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillText('do limite usado', 98 + w, 566);
  });
  if (card.logo) {
    const img = new Image();
    img.onload = () => {
      const ctx = (texture.image as HTMLCanvasElement).getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(844, 62, 110, 110, 28);
      ctx.clip();
      ctx.drawImage(img, 844, 62, 110, 110);
      ctx.restore();
      texture.needsUpdate = true;
      onReady();
    };
    img.src = card.logo;
  }
  return texture;
}

const backTexture = (card: WalletCard) =>
  canvasOf((ctx, display, text) => {
    paint(ctx, card.color, true);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 60, TEX_W, 96);
    const [main, ...rest] = card.back;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `500 34px ${text}`;
    ctx.fillText(main.label, 80, 246);
    ctx.fillStyle = '#fff';
    ctx.font = `800 92px ${display}`;
    ctx.fillText(fit(ctx, main.value, 860), 80, 340);
    rest.forEach((r, i) => {
      const x = 80 + i * 300;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `500 32px ${text}`;
      ctx.fillText(r.label, x, 468);
      ctx.fillStyle = '#fff';
      ctx.font = `700 52px ${display}`;
      ctx.fillText(fit(ctx, r.value, 280), x, 532);
    });
  });

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uLiquid, uLine;
  uniform float uLevel, uTime, uDim;
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    // cantos arredondados
    vec2 size = vec2(${W.toFixed(2)}, ${H.toFixed(2)});
    vec2 q = abs(vUv - 0.5) * size - size * 0.5 + ${RADIUS.toFixed(2)};
    float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${RADIUS.toFixed(2)};
    float alpha = 1.0 - smoothstep(-0.012, 0.0, r);
    vec3 col = texture2D(uMap, vUv).rgb;

    // líquido: sobe até o limite usado, com a superfície acesa
    float wave = sin(vUv.x * 9.0 + uTime * 1.5) * 0.014 + sin(vUv.x * 17.0 - uTime * 2.1) * 0.007;
    float d = uLevel + wave * step(0.001, uLevel) - vUv.y;
    float inside = smoothstep(0.0, 0.006, d) * step(0.001, uLevel);
    col += uLiquid * inside * (0.12 + 0.2 * exp(-d * 4.5));
    col += uLine * exp(-abs(d) * 70.0) * step(0.001, uLevel) * 0.95;
    col += uLine * exp(-max(d, 0.0) * 9.0) * inside * 0.16;
    // bolhas subindo
    vec2 cell = vec2(vUv.x * 13.0, vUv.y * 8.0 - uTime * 0.35);
    vec2 id = floor(cell);
    float n = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
    float bubble = smoothstep(0.16 * n + 0.04, 0.0, length(fract(cell) - vec2(0.3 + 0.4 * n, 0.5)));
    col += uLiquid * bubble * step(0.72, n) * inside * 0.35;

    // reflexo que corre quando o cartão gira
    float band = vUv.x * 0.8 + vUv.y * 0.35 + vN.x * 2.4 + vN.y * 0.9;
    col += vec3(1.0) * (exp(-pow((band - 1.02) * 7.0, 2.0)) * 0.13 + exp(-pow((band - 0.78) * 22.0, 2.0)) * 0.08);
    col += uLiquid * smoothstep(-0.03, -0.006, r) * 0.45;
    gl_FragColor = vec4(col * uDim, alpha);
    #include <colorspace_fragment>
  }
`;

const faceMaterial = () =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uMap: { value: null }, uLiquid: { value: new Color() }, uLine: { value: new Color() }, uLevel: { value: 0 }, uTime: { value: 0 }, uDim: { value: 1 } },
    transparent: true,
  });

/** Com três ou mais, a carteira dá a volta e sempre há cartão dos dois lados. */
const loops = (count: number) => count > 2;

interface Rig {
  /** Posição da carteira: 1,4 = entre o segundo e o terceiro cartão. */
  at: number;
  /** Quanto o dedo já arrastou, em cartões. */
  drag: number;
}

function Card3D({ card, index, count, rig, flipped, front, still, onPick }: {
  card: WalletCard;
  index: number;
  count: number;
  rig: React.RefObject<Rig>;
  flipped: boolean;
  front: boolean;
  still: boolean;
  onPick: () => void;
}) {
  const group = useRef<Group>(null);
  const tilt = useRef<Group>(null);
  const mouse = useMouse();
  const [hover, setHover] = useState(false);
  const [ready, setReady] = useState(0);
  const faces = useMemo(() => ({ front: faceMaterial(), back: faceMaterial() }), []);
  const key = JSON.stringify(card);
  useEffect(() => {
    const f = frontTexture(card, () => setReady((n) => n + 1));
    const b = backTexture(card);
    const hsl = { h: 0, s: 0, l: 0 };
    new Color(card.color).getHSL(hsl);
    const glow = new Color().setHSL(hsl.h, Math.max(0.35, hsl.s), 0.62);
    faces.front.uniforms.uMap.value = f;
    faces.back.uniforms.uMap.value = b;
    faces.front.uniforms.uLiquid.value.copy(glow);
    faces.back.uniforms.uLiquid.value.copy(glow);
    // perto do limite o cartão continua na cor dele: só a superfície fica coral
    faces.front.uniforms.uLine.value.copy(card.used >= 0.9 ? new Color(DANGER) : glow);
    setReady((n) => n + 1);
    return () => {
      f.dispose();
      b.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, faces]);
  useEffect(
    () => () => {
      faces.front.dispose();
      faces.back.dispose();
    },
    [faces],
  );
  useRedrawOn(ready, flipped, front, hover);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    const t = tilt.current;
    if (!g || !t) return;
    let d = index - rig.current.at;
    if (loops(count)) d -= Math.round(d / count) * count;
    const far = Math.abs(d);
    const side = Math.sign(d) * Math.min(1, far);
    // na volta o cartão troca de lado: encolhe até sumir antes de reaparecer
    const size = loops(count) ? MathUtils.smoothstep(count / 2 - far, 0, 0.5) : 1;
    g.visible = far < 3.6 && size > 0.01;
    g.scale.setScalar(Math.max(0.01, size));
    g.position.set(side * 2.15 + Math.sign(d) * Math.max(0, far - 1) * 0.72, 0, -Math.min(1, far) * 1.5 - Math.max(0, far - 1) * 0.7);
    g.rotation.y = -side * 0.62;
    const near = 1 - Math.min(1, far);
    const k = easing(dt, 7, still);
    const live = still ? 0 : 1;
    const turn = flipped ? Math.PI : 0;
    t.rotation.y += (turn + near * live * (mouse.current.x * 0.32 + Math.sin(clock.elapsedTime * 0.6) * 0.05) - t.rotation.y) * k;
    t.rotation.x += (near * live * mouse.current.y * 0.2 - 0.04 - t.rotation.x) * k;
    t.position.y += ((hover ? 0.08 : 0) + near * live * Math.sin(clock.elapsedTime * 1.1) * 0.035 - t.position.y) * k;
    const { uLevel, uTime, uDim } = faces.front.uniforms;
    uLevel.value += (Math.min(1, Math.max(0, card.used)) - uLevel.value) * easing(dt, 2.2, still);
    uTime.value = still ? 0 : clock.elapsedTime + index * 3;
    uDim.value = 0.5 + 0.5 * near + (hover ? 0.15 * (1 - near) : 0);
    faces.back.uniforms.uDim.value = uDim.value;
  });

  return (
    <group ref={group}>
      <group ref={tilt}>
        <mesh geometry={body()} dispose={null} {...pickable(onPick, setHover)}>
          <TechMaterial color={card.color} metalness={0.7} roughness={0.25} rim={front ? 0.9 : 0.4} scan={0} />
        </mesh>
        <mesh material={faces.front} position={[0, 0, DEPTH / 2 + 0.004]} raycast={() => null}>
          <planeGeometry args={[W, H]} />
        </mesh>
        <mesh material={faces.back} position={[0, 0, -DEPTH / 2 - 0.004]} rotation={[0, Math.PI, 0]} raycast={() => null}>
          <planeGeometry args={[W, H]} />
        </mesh>
      </group>
    </group>
  );
}

function Frame({ rig, index, count, still }: { rig: React.RefObject<Rig>; index: number; count: number; still: boolean }) {
  useRedrawOn(index);
  useFrame(({ camera, size }, dt) => {
    let goal = index - rig.current.drag;
    if (loops(count)) goal += Math.round((rig.current.at - goal) / count) * count;
    else goal = MathUtils.clamp(goal, -0.35, count - 0.65);
    rig.current.at += (goal - rig.current.at) * easing(dt, rig.current.drag ? 24 : 7, still);
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max(3.15 / (2 * tan), (W + 0.65) / (2 * tan * (size.width / size.height)));
    // só dois: o par fica centrado, e não o da frente
    const x = count === 2 ? (0.5 - rig.current.at) * 1.7 : 0;
    camera.position.set(x, 0.35, dist);
    camera.lookAt(x, -0.12, 0);
  });
  return null;
}

export default function CardWalletScene({ cards, selected, flipped, onSelect, onFlip, className }: {
  cards: WalletCard[];
  selected: number;
  flipped: boolean;
  onSelect: (index: number) => void;
  onFlip: () => void;
  className?: string;
}) {
  const still = useReducedMotion();
  const rig = useRef<Rig>({ at: selected, drag: 0 });
  const start = useRef<number | null>(null);
  const dragged = useRef(false);

  const end = () => {
    if (start.current === null) return;
    start.current = null;
    const moved = rig.current.drag;
    rig.current.drag = 0;
    if (Math.abs(moved) <= 0.18) return;
    const to = selected - (Math.round(moved) || Math.sign(moved));
    const n = cards.length;
    onSelect(loops(n) ? ((to % n) + n) % n : MathUtils.clamp(to, 0, n - 1));
  };

  return (
    <div
      className="touch-pan-y select-none"
      onPointerDown={(e) => {
        start.current = e.clientX;
        dragged.current = false;
      }}
      onPointerMove={(e) => {
        if (start.current === null) return;
        const dx = e.clientX - start.current;
        if (Math.abs(dx) > 8) dragged.current = true;
        if (dragged.current) rig.current.drag = dx / 210;
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
    >
      <SceneCanvas className={className} shadows={false} camera={{ position: [0, 0.35, 6], fov: 30 }}>
        <Frame rig={rig} index={selected} count={cards.length} still={still} />
        <StudioLights shadows={false} />
        {cards.map((c, i) => (
          <Card3D
            key={c.id}
            card={c}
            index={i}
            count={cards.length}
            rig={rig}
            front={i === selected}
            flipped={flipped && i === selected}
            still={still}
            onPick={() => {
              if (dragged.current) return; // foi um arrasto, não um clique
              if (i === selected) onFlip();
              else onSelect(i);
            }}
          />
        ))}
        <HoloBase position={[0, -1.2, 0]} radius={1.75} />
      </SceneCanvas>
    </div>
  );
}
