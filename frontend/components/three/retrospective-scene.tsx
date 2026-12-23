'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, MathUtils, ShaderMaterial, type Group, type SpriteMaterial } from 'three';
import type { Retrospective } from '@/utils/retrospective';
import { halo } from './glow';
import { palette } from './palette';
import { SceneCanvas, useReducedMotion } from './stage';

/*
 * As partículas da retrospectiva: as mesmas do começo ao fim, que se
 * reorganizam a cada tela. Formam o ano, as torres do que entrou e saiu, a
 * porcentagem guardada, os meses e as categorias.
 */

export type RetroShape = 'cloud' | 'year' | 'flow' | 'saved' | 'months' | 'categories' | 'finale';

const DESKTOP = 11_000;
const MOBILE = 6_000;
const CORAL = '#ff8f78';
const MORPH_SECONDS = 1.7;

interface Cloud {
  pos: Float32Array;
  col: Float32Array;
}

type Point = [x: number, y: number, z: number, color: Color];

/** Aleatório com semente: a mesma forma sai igual em toda visita. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cloudOf(count: number, seed: number, point: (i: number, rnd: () => number) => Point): Cloud {
  const rnd = seeded(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, y, z, c] = point(i, rnd);
    pos.set([x, y, z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  return { pos, col };
}

const color = (hex: string) => new Color(hex);

/** Poeira em volta da forma: umas poucas partículas dão profundidade ao fundo. */
const dust = (rnd: () => number, c: Color): Point => [(rnd() - 0.5) * 26, (rnd() - 0.5) * 15, -2 - rnd() * 9, c];
const DUST = 0.13;

/** Pontos dentro de um texto desenhado com a fonte dos títulos do site. */
function textPixels(text: string): { points: [number, number][]; ratio: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { points: [], ratio: 1 };
  const family = getComputedStyle(document.body).getPropertyValue('--font-display') || 'sans-serif';
  const font = `800 220px ${family}, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  const h = 260;
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  const { data } = ctx.getImageData(0, 0, w, h);
  const points: [number, number][] = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 128) points.push([x / w - 0.5, 0.5 - y / h]);
  return { points, ratio: h / w };
}

function textCloud(count: number, text: string, width: number, from: string, to: string): Cloud {
  const { points, ratio } = textPixels(text);
  const a = color(from);
  const b = color(to);
  return cloudOf(count, 7, (_, rnd) => {
    const c = a.clone().lerp(b, rnd());
    if (points.length === 0 || rnd() < DUST) return dust(rnd, c);
    const [x, y] = points[Math.floor(rnd() * points.length)];
    return [(x + (rnd() - 0.5) * 0.006) * width, (y + (rnd() - 0.5) * 0.012) * width * ratio, (rnd() - 0.5) * 0.9, c];
  });
}

/** Colunas de luz: `height` pode ser negativo (o mês em que faltou desce). */
function columns(count: number, bars: { x: number; height: number; color: string }[], width: number, floor: number): Cloud {
  const colors = bars.map((b) => color(b.color));
  const weights = bars.map((b) => Math.abs(b.height) + 0.15);
  const total = weights.reduce((s, v) => s + v, 0);
  return cloudOf(count, 11, (_, rnd) => {
    let pick = rnd() * total;
    let i = 0;
    while (i < bars.length - 1 && (pick -= weights[i]) > 0) i++;
    if (rnd() < DUST) return dust(rnd, colors[i]);
    const { x, height } = bars[i];
    // na casca da coluna, e não no miolo: a forma fica nítida
    const side = Math.floor(rnd() * 4);
    const u = rnd() - 0.5;
    const px = side < 2 ? u : side === 2 ? -0.5 : 0.5;
    const pz = side < 2 ? (side === 0 ? -0.5 : 0.5) : u;
    const top = rnd() < 0.16;
    const y = floor + (top ? height : height * rnd());
    return [x + (top ? rnd() - 0.5 : px) * width, y, (top ? rnd() - 0.5 : pz) * width, colors[i]];
  });
}

function shapeOf(shape: RetroShape, retro: Retrospective | null, count: number): Cloud {
  const green = color(palette.emeraldLight);
  const mint = color(palette.mint);
  const gold = color(palette.gold);
  if (retro && shape === 'year') return textCloud(count, String(retro.year), 9.6, palette.emeraldLight, palette.mint);
  if (retro && shape === 'saved') return textCloud(count, `${retro.savedPct}%`, 8, palette.gold, '#f6d78a');
  if (retro && shape === 'flow') {
    const max = Math.max(retro.income, retro.expense, 1);
    return columns(count, [
      { x: -1.9, height: Math.max(0.08, (retro.income / max) * 3.9), color: palette.emeraldLight },
      { x: 1.9, height: Math.max(0.08, (retro.expense / max) * 3.9), color: CORAL },
    ], 1.9, -2.2);
  }
  if (retro && shape === 'months') {
    const max = Math.max(1, ...retro.months.map((m) => Math.abs(m ?? 0)));
    const down = Math.max(0, ...retro.months.map((m) => -(m ?? 0))) / max;
    const span = 4.6 / (1 + down);
    return columns(count, retro.months.map((m, i) => ({
      x: (i - 5.5) * 0.86,
      height: m === null ? 0.03 : (m / max) * span || 0.05,
      color: m !== null && m < 0 ? CORAL : retro.best?.month === i ? palette.gold : palette.emeraldLight,
    })), 0.52, -2.3 + down * span);
  }
  if (retro && shape === 'categories' && retro.categories.length > 0) {
    const ends: number[] = [];
    retro.categories.reduce((s, c, i) => (ends[i] = s + c.share), 0);
    const colors = retro.categories.map((c) => {
      // cor escura de categoria sumiria no fundo preto
      const out = color(/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : palette.emeraldMid);
      const hsl = { h: 0, s: 0, l: 0 };
      out.getHSL(hsl);
      return out.setHSL(hsl.h, hsl.s, Math.max(0.55, hsl.l));
    });
    return cloudOf(count, 23, (_, rnd) => {
      const at = rnd();
      const i = Math.max(0, ends.findIndex((e) => at <= e));
      if (rnd() < DUST) return dust(rnd, colors[i]);
      const start = i === 0 ? 0 : ends[i - 1];
      // um respiro entre as fatias
      const gap = Math.min(0.006, retro.categories[i].share * 0.2);
      const a = Math.PI / 2 - MathUtils.lerp(start + gap, start + retro.categories[i].share - gap, rnd()) * Math.PI * 2;
      const tube = rnd() * Math.PI * 2;
      const r = 1.95 + Math.cos(tube) * 0.55;
      return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(tube) * 0.55, colors[i]];
    });
  }
  if (shape === 'finale') {
    // anel de luz em volta do cartão
    return cloudOf(count, 31, (_, rnd) => {
      const a = rnd() * Math.PI * 2;
      const r = 4.6 + Math.pow(rnd(), 2.2) * 5 * (rnd() < 0.5 ? -0.25 : 1);
      return [Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.82, (rnd() - 0.5) * 2 - 1, rnd() < 0.3 ? gold : rnd() < 0.5 ? green : mint];
    });
  }
  return cloudOf(count, 3, (_, rnd) => {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = 2.6 + rnd() * 0.5 + (rnd() < 0.2 ? rnd() * 5 : 0);
    const s = Math.sqrt(1 - u * u);
    return [Math.cos(a) * s * r, u * r, Math.sin(a) * s * r, rnd() < 0.5 ? green : mint];
  });
}

const vertexShader = /* glsl */ `
  attribute vec3 aTo, aFromColor, aToColor;
  attribute float aSeed;
  uniform float uT, uTime, uScale, uStill;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    // cada partícula sai na sua hora e faz a sua curva até o novo lugar
    float t = clamp((uT - aSeed * 0.35) / 0.65, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 p = mix(position, aTo, t);
    float swirl = sin(t * 3.14159265);
    float a = aSeed * 40.0;
    p += swirl * vec3(cos(a), sin(a * 1.7), sin(a)) * (0.7 + aSeed * 1.6);
    p += (1.0 - uStill) * 0.035 * vec3(sin(uTime * 0.9 + a), cos(uTime * 0.8 + a * 1.3), sin(uTime * 0.7 + a * 2.1));
    vColor = mix(aFromColor, aToColor, t);
    float twinkle = mix(0.78 + 0.22 * sin(uTime * (1.0 + aSeed * 2.0) + a), 1.0, uStill);
    vAlpha = twinkle * (0.55 + 0.45 * fract(aSeed * 17.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * (0.075 + 0.09 * pow(fract(aSeed * 91.0), 3.0)) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    a = a * a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`;

const ease = (x: number) => x * x * (3 - 2 * x);

function Particles({ retro, shape, still }: { retro: Retrospective | null; shape: RetroShape; still: boolean }) {
  const { size, viewport, invalidate } = useThree();
  const compact = size.width < 640;
  const count = compact ? MOBILE : DESKTOP;
  const group = useRef<Group>(null);
  const progress = useRef(1);
  const mouse = useRef({ x: 0, y: 0 });

  const { geometry, material } = useMemo(() => {
    const g = new BufferGeometry();
    const first = shapeOf('cloud', null, count);
    const rnd = seeded(99);
    g.setAttribute('position', new BufferAttribute(first.pos, 3));
    g.setAttribute('aTo', new BufferAttribute(first.pos.slice(), 3));
    g.setAttribute('aFromColor', new BufferAttribute(first.col, 3));
    g.setAttribute('aToColor', new BufferAttribute(first.col.slice(), 3));
    g.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: count }, rnd), 1));
    const m = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uT: { value: 1 }, uTime: { value: 0 }, uScale: { value: 1 }, uStill: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [count]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useLayoutEffect(() => {
    const next = shapeOf(shape, retro, count);
    const from = geometry.getAttribute('position') as BufferAttribute;
    const to = geometry.getAttribute('aTo') as BufferAttribute;
    const fromColor = geometry.getAttribute('aFromColor') as BufferAttribute;
    const toColor = geometry.getAttribute('aToColor') as BufferAttribute;
    const seed = geometry.getAttribute('aSeed') as BufferAttribute;
    // quem avança no meio da transição parte de onde as partículas estão, sem salto
    for (let i = 0; i < count; i++) {
      const t = ease(MathUtils.clamp((progress.current - seed.array[i] * 0.35) / 0.65, 0, 1));
      for (let k = i * 3; k < i * 3 + 3; k++) {
        from.array[k] += (to.array[k] - from.array[k]) * t;
        fromColor.array[k] += (toColor.array[k] - fromColor.array[k]) * t;
      }
    }
    to.array.set(next.pos);
    toColor.array.set(next.col);
    [from, to, fromColor, toColor].forEach((a) => (a.needsUpdate = true));
    progress.current = still ? 1 : 0;
    invalidate();
  }, [shape, retro, count, geometry, still, invalidate]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') mouse.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    progress.current = still ? 1 : Math.min(1, progress.current + dt / MORPH_SECONDS);
    material.uniforms.uT.value = progress.current;
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uStill.value = still ? 1 : 0;
    material.uniforms.uScale.value = size.height * viewport.dpr;
    // a forma mais larga tem uns 10,5 de largura; o texto fica embaixo
    const aspect = size.width / size.height;
    const tan = Math.tan((40 * Math.PI) / 360);
    const dist = Math.max(11.5, 11 / (2 * tan * aspect));
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    if (!group.current) return;
    const lift = shape === 'finale' || shape === 'cloud' ? 0 : (compact ? 0.15 : 0.1) * dist * tan * 2;
    // colunas e anel ganham profundidade de lado; texto fica quase de frente, para ler
    const turn = shape === 'flow' || shape === 'months' ? 0.32 : shape === 'categories' ? -0.3 : 0;
    const tilt = shape === 'flow' || shape === 'months' ? 0.16 : shape === 'categories' ? -0.35 : 0;
    const k = still ? 1 : 1 - Math.exp(-dt * 2.6);
    const sway = still ? 0 : 1;
    const g = group.current;
    g.position.y += (lift - g.position.y) * k;
    // no celular a câmera se afasta para o ano caber; o que é estreito cresce
    const scale = compact && (shape === 'flow' || shape === 'categories') ? 1.6 : 1;
    g.scale.setScalar(g.scale.x + (scale - g.scale.x) * k);
    g.rotation.y += (turn + sway * (mouse.current.x * 0.22 + Math.sin(clock.elapsedTime * 0.35) * 0.07) - g.rotation.y) * k;
    g.rotation.x += (tilt + sway * mouse.current.y * 0.12 - g.rotation.x) * k;
  });

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

const GLOW: Record<RetroShape, string> = {
  cloud: palette.emeraldMid, year: palette.emeraldMid, flow: palette.emeraldMid, saved: palette.goldDeep,
  months: palette.emeraldMid, categories: '#2c5f8a', finale: palette.emeraldLight,
};

export default function RetrospectiveScene({ retro, shape, className }: { retro: Retrospective | null; shape: RetroShape; className?: string }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas alwaysOn className={className} shadows={false} dpr={[1, 1.75]} gl={{ antialias: false, powerPreference: 'high-performance' }} camera={{ position: [0, 0, 14], fov: 40, near: 0.1, far: 200 }}>
      <Glow color={GLOW[shape]} />
      <Particles retro={retro} shape={shape} still={still} />
    </SceneCanvas>
  );
}

/** Luz difusa atrás das partículas, que muda de cor com o assunto. */
function Glow({ color: hex }: { color: string }) {
  const still = useReducedMotion();
  const { invalidate } = useThree();
  const material = useRef<SpriteMaterial>(null);
  const [first] = useState(hex);
  const target = useMemo(() => new Color(hex), [hex]);
  useEffect(() => invalidate(), [target, invalidate]);
  useFrame((_, dt) => {
    material.current?.color.lerp(target, still ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 2));
  });
  return (
    <sprite position={[0, 0.8, -6]} scale={[34, 24, 1]}>
      <spriteMaterial ref={material} map={halo()} color={first} transparent opacity={0.5} depthWrite={false} depthTest={false} />
    </sprite>
  );
}
