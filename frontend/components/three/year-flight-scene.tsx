'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Fog,
  InstancedMesh,
  MathUtils,
  Object3D,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type Sprite,
} from 'three';
import type { Flight, FlightStop } from '@/utils/year-flight';
import { coinAssets } from './finance-objects';
import { palette } from './palette';
import { SceneCanvas, useReducedMotion } from './stage';

/*
 * Voo pelo ano: cada mês é um portal numa cidade à noite. A torre verde é o que
 * entrou, a coral é o que saiu, na mesma escala. A estrada (e a câmera com ela)
 * sobe quando sobra dinheiro e desce quando falta: a altura é o acumulado do
 * ano. Depois do último mês a câmera se afasta e mostra o ano inteiro.
 *
 * Sempre no escuro, nos dois temas: é uma cena de cinema, não uma tela do app.
 */

const GAP = 13;
const TOWER_X = 4.7;
const TOWER_H = 9;
const NIGHT = '#050d0b';
const GREEN = palette.emeraldLight;
const RED = '#ff8f78';

/** Névoa única para os materiais da casa e os do three: afasta na vista final. */
const fog = { near: { value: 14 }, far: { value: 62 }, color: { value: new Color(NIGHT) } };
const clock = { value: 0 };

const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/* ───────────────────────── Trajeto ───────────────────────── */

type Route = { curve: CatmullRomCurve3; at: (stop: number, out: Vector3) => Vector3; count: number };

function makeRoute(stops: FlightStop[]): Route {
  const lo = Math.min(0, ...stops.map((s) => s.total));
  const hi = Math.max(0, ...stops.map((s) => s.total));
  const y = (total: number) => 1.5 + ((total - lo) / (hi - lo || 1)) * 5.5;
  const n = stops.length;
  const point = (i: number, total: number) => new Vector3(Math.sin(i * 1.15 + 0.4) * 1.5, y(total), -i * GAP);
  // dois pontos antes do primeiro mês e um depois do último: a câmera precisa de pista
  const points = [
    point(-2, 0),
    point(-1, 0),
    ...stops.map((s, i) => point(i, s.total)),
    point(n, stops[n - 1].total),
  ];
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  return {
    curve,
    count: n,
    at: (stop, out) => curve.getPoint(MathUtils.clamp((stop + 2) / (points.length - 1), 0, 1), out),
  };
}

/* ───────────────────────── Torres ───────────────────────── */

const towerVertex = /* glsl */ `
  varying vec3 vPos, vNormal2;
  varying float vDepth;
  void main() {
    vPos = position;
    vNormal2 = normal;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const towerFragment = /* glsl */ `
  uniform vec3 uColor, uFogColor, uSize;
  uniform float uSeed, uTime, uFogNear, uFogFar;
  varying vec3 vPos, vNormal2;
  varying float vDepth;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
  void main() {
    vec3 n = abs(vNormal2);
    float h = (vPos.y + uSize.y * 0.5) / uSize.y;
    vec3 body = vec3(0.003, 0.009, 0.007) + uColor * 0.012;
    vec3 c;
    if (n.y > 0.5) {
      c = body + uColor * 0.55;
    } else {
      bool side = n.x > 0.5;
      float along = side ? vPos.z : vPos.x;
      float halfW = (side ? uSize.z : uSize.x) * 0.5;
      vec2 grid = vec2((along + halfW) * 4.2, (vPos.y + uSize.y * 0.5) * 3.4);
      vec2 cell = floor(grid);
      vec2 f = fract(grid);
      vec2 w = fwidth(grid);
      float pane = smoothstep(0.2 - w.x, 0.2 + w.x, f.x) * (1.0 - smoothstep(0.8 - w.x, 0.8 + w.x, f.x))
                 * smoothstep(0.26 - w.y, 0.26 + w.y, f.y) * (1.0 - smoothstep(0.7 - w.y, 0.7 + w.y, f.y));
      float r = hash(cell + (side ? 31.0 : 0.0));
      float lit = step(0.42, r) * (0.35 + 0.65 * hash(cell.yx + 7.0));
      // algumas janelas acendem e apagam devagar
      lit *= r > 0.9 ? 0.5 + 0.5 * sin(uTime * 1.4 + r * 90.0) : 1.0;
      // de longe a janela fica menor que um pixel: vira o brilho médio, sem cintilar
      pane = mix(pane * lit, 0.13, smoothstep(0.35, 0.9, max(w.x, w.y)));
      c = body + uColor * pane * (0.45 + 1.0 * h);
      float edge = smoothstep(halfW - 0.05, halfW - 0.015, abs(along));
      c += uColor * edge * (0.25 + 0.6 * h);
      c += uColor * smoothstep(uSize.y * 0.5 - 0.09, uSize.y * 0.5 - 0.03, vPos.y) * 1.1;
      // o reflexo da luz da rua sobe pela base
      c += uColor * exp(-h * uSize.y * 1.5) * 0.2;
    }
    c = mix(c, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

function TowerBlock({ size, position, color, seed }: { size: [number, number, number]; position: [number, number, number]; color: string; seed: number }) {
  const [w, h, d] = size;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: towerVertex,
        fragmentShader: towerFragment,
        uniforms: {
          uColor: { value: new Color(color) },
          uSize: { value: new Vector3(w, h, d) },
          uSeed: { value: seed },
          uTime: clock,
          uFogNear: fog.near,
          uFogFar: fog.far,
          uFogColor: fog.color,
        },
      }),
    [color, w, h, d, seed],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh position={position} material={material}>
      <boxGeometry args={size} />
    </mesh>
  );
}

let haloTexture: CanvasTexture | undefined;
function halo() {
  if (haloTexture) return haloTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return (haloTexture = new CanvasTexture(c));
}

/** Uma torre com dois ombros. A altura do corpo principal é o valor; os ombros só dão silhueta. */
function Tower({ value, max, side, index, z, progress, still }: { value: number; max: number; side: -1 | 1; index: number; z: number; progress: RefObject<number>; still: boolean }) {
  const ref = useRef<Group>(null);
  const h = (value / max) * TOWER_H;
  const color = side < 0 ? GREEN : RED;
  const seed = index * 3.7 + (side < 0 ? 0 : 50);
  // cresce quando a câmera se aproxima
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const target = still || progress.current > index - 2.1 ? 1 : 0.001;
    g.scale.y = still ? 1 : MathUtils.damp(g.scale.y, target, 2.6, Math.min(dt, 0.1));
  });
  if (value <= 0) return null;
  const tall = Math.max(h, 0.15);
  const a = 0.45 + noise(seed) * 0.25;
  const b = 0.3 + noise(seed + 1) * 0.2;
  return (
    <group ref={ref} position={[side * TOWER_X, 0, z]} scale={[1, still ? 1 : 0.001, 1]}>
      <TowerBlock size={[2, tall, 2]} position={[0, tall / 2, 0]} color={color} seed={seed} />
      {tall > 1 && (
        <>
          <TowerBlock size={[1.2, tall * a, 1.4]} position={[side * 1.7, (tall * a) / 2, 0.5]} color={color} seed={seed + 11} />
          <TowerBlock size={[1.5, tall * b, 1.1]} position={[side * 0.4, (tall * b) / 2, -1.65]} color={color} seed={seed + 23} />
        </>
      )}
      <sprite position={[0, tall + 0.1, 0]} scale={[5.5, 3.2, 1]}>
        <spriteMaterial map={halo()} color={color} transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Prédios apagados ao fundo: só cenário, mais baixos e sem cor de valor. */
let skylineTexture: CanvasTexture | undefined;
function skylineWindows() {
  if (skylineTexture) return skylineTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#04100c';
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 8 * 18; i++) {
      if (noise(i + 0.2) < 0.62) continue;
      ctx.fillStyle = `rgba(110, 200, 165, ${0.25 + noise(i + 0.6) * 0.6})`;
      ctx.fillRect((i % 8) * 8 + 2, Math.floor(i / 8) * 7 + 2, 4, 3);
    }
  }
  skylineTexture = new CanvasTexture(c);
  skylineTexture.colorSpace = SRGBColorSpace;
  return skylineTexture;
}

function Skyline({ length, progress }: { length: number; progress: RefObject<number> }) {
  const mesh = useRef<InstancedMesh>(null);
  const count = length * 14;
  // na vista final eles baixam, para não ficar na frente do ano
  useFrame(() => {
    if (mesh.current) mesh.current.scale.y = 1 - MathUtils.smoothstep(progress.current, length - 1, length) * 0.8;
  });
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new Object3D();
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const h = 1.4 + noise(i + 0.3) ** 2 * 6.5;
      o.position.set(side * (10 + noise(i + 0.1) * 20), h / 2, GAP - noise(i + 0.7) * (length + 3) * GAP);
      o.scale.set(1 + noise(i + 0.5) * 1.8, h, 1 + noise(i + 0.9) * 1.8);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count, length]);
  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial map={skylineWindows()} color="#8fb5a6" />
    </instancedMesh>
  );
}

/* ───────────────────────── Estrada ───────────────────────── */

const roadVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const roadFragment = /* glsl */ `
  uniform vec3 uColor, uFogColor;
  uniform float uTime, uFogNear, uFogFar;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float w = fwidth(x);
    float edge = smoothstep(0.9 - w, 0.9 + w, x);
    // setas correndo para a frente
    float chevron = fract(vUv.y * 0.55 + x * 0.32 - uTime * 0.55);
    float arrow = smoothstep(0.0, 0.05, chevron) * (1.0 - smoothstep(0.12, 0.42, chevron)) * (1.0 - smoothstep(0.55, 0.72, x));
    float a = edge * 0.95 + arrow * 0.42 + 0.1;
    a *= 1.0 - smoothstep(uFogNear, uFogFar, vDepth);
    a *= smoothstep(1.5, 5.0, vDepth);
    gl_FragColor = vec4(uColor * (0.75 + edge * 0.5), a);
    #include <colorspace_fragment>
  }
`;

function Road({ route }: { route: Route }) {
  const geometry = useMemo(() => {
    const steps = route.count * 40 + 80;
    const pos = new Float32Array((steps + 1) * 6);
    const uv = new Float32Array((steps + 1) * 4);
    const index: number[] = [];
    const p = new Vector3();
    const t = new Vector3();
    let run = 0;
    const prev = new Vector3();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      route.curve.getPoint(u, p);
      route.curve.getTangent(u, t);
      if (i) run += p.distanceTo(prev);
      prev.copy(p);
      const len = Math.hypot(t.x, t.z) || 1;
      const sx = (-t.z / len) * 0.85;
      const sz = (t.x / len) * 0.85;
      pos.set([p.x - sx, p.y, p.z - sz, p.x + sx, p.y, p.z + sz], i * 6);
      uv.set([0, run, 1, run], i * 4);
      if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }, [route]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: roadVertex,
        fragmentShader: roadFragment,
        uniforms: { uColor: { value: new Color(palette.mint) }, uTime: clock, uFogNear: fog.near, uFogFar: fog.far, uFogColor: fog.color },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

/* ───────────────────────── Portais ───────────────────────── */

function useWord(text: string, color: string) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (ctx) {
      const family = getComputedStyle(document.body).getPropertyValue('--font-display') || 'system-ui';
      ctx.font = `700 118px ${family}, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = color;
      ctx.shadowBlur = 34;
      ctx.fillStyle = '#f2fff9';
      ctx.fillText(text, 512, 100);
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

const RING = 2.35;

/** Portal do mês: anel na cor da sobra e, quando sobrou, moedas girando em volta (mais sobra, mais moedas). */
function Gate({ stop, index, route, maxLeft, best, progress }: { stop: FlightStop; index: number; route: Route; maxLeft: number; best: boolean; progress: RefObject<number> }) {
  const { position, turn } = useMemo(() => {
    const position = route.at(index, new Vector3());
    const ahead = route.at(index + 0.05, new Vector3());
    return { position, turn: Math.atan2(position.x - ahead.x, position.z - ahead.z) };
  }, [route, index]);
  const color = stop.left < 0 ? RED : GREEN;
  const word = useWord(stop.name, best ? palette.gold : color);
  const coins = stop.left > 0 ? Math.max(1, Math.round((stop.left / maxLeft) * 12)) : 0;
  const orbit = useRef<InstancedMesh>(null);
  const dashes = useRef<Group>(null);
  const label = useRef<Sprite>(null);
  const { geometry, materials } = coinAssets();
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(() => {
    const t = clock.value;
    if (dashes.current) dashes.current.rotation.z = -t * 0.35;
    const p = progress.current;
    if (label.current) {
      // no voo só os próximos nomes aparecem, para não se empilharem; na vista final, todos e maiores
      const all = MathUtils.smoothstep(p, route.count - 1, route.count);
      const near = 1 - MathUtils.smoothstep(index - p, 1.2, 2.6);
      const s = 1 + all * Math.min(1.5, route.count * 0.14);
      label.current.scale.set(5.6 * s, 1.05 * s, 1);
      label.current.position.y = RING + 1.35 + all * 1.6;
      label.current.material.opacity = Math.max(near, all);
    }
    const m = orbit.current;
    if (!m) return;
    for (let i = 0; i < coins; i++) {
      const a = (i / coins) * Math.PI * 2 + t * 0.4;
      dummy.position.set(Math.cos(a) * (RING + 0.62), Math.sin(a) * (RING + 0.62), Math.sin(a * 2 + index) * 0.15);
      dummy.rotation.set(Math.PI / 2, 0, t * 1.6 + i);
      dummy.scale.setScalar(0.62);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[position.x, position.y + 1.3, position.z]} rotation={[0, turn, 0]}>
      <mesh>
        <torusGeometry args={[RING, 0.045, 10, 96]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <group ref={dashes}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
            <torusGeometry args={[RING - 0.2, 0.022, 8, 40, Math.PI * 0.42]} />
            <meshBasicMaterial color={color} transparent opacity={0.75} />
          </mesh>
        ))}
      </group>
      <sprite scale={[9.5, 9.5, 1]} position={[0, 0, -0.3]}>
        <spriteMaterial map={halo()} color={color} transparent opacity={0.2} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <sprite ref={label} position={[0, RING + 1.35, 0]} scale={[5.6, 1.05, 1]}>
        <spriteMaterial map={word} transparent depthWrite={false} toneMapped={false} fog={false} />
      </sprite>
      {coins > 0 && <instancedMesh ref={orbit} args={[geometry, materials, coins]} frustumCulled={false} dispose={null} />}
    </group>
  );
}

/* ───────────────────────── Chão e ar ───────────────────────── */

const gridFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFogNear, uFogFar;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vec2 g = vUv * 200.0;
    vec2 w = fwidth(g);
    vec2 l = 1.0 - smoothstep(vec2(0.0), w * 1.4, abs(fract(g - 0.5) - 0.5));
    float a = max(l.x, l.y) * 0.2 * (1.0 - smoothstep(0.3, 0.8, max(w.x, w.y)));
    a *= 1.0 - smoothstep(uFogNear, uFogFar, vDepth);
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

function Ground({ length, reflective }: { length: number; reflective: boolean }) {
  const z = -((length - 1) * GAP) / 2;
  const grid = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: roadVertex,
        fragmentShader: gridFragment,
        uniforms: { uColor: { value: new Color(palette.emeraldMid) }, uFogNear: fog.near, uFogFar: fog.far },
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => grid.dispose(), [grid]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, z]}>
        <planeGeometry args={[400, 400]} />
        {reflective ? (
          <MeshReflectorMaterial
            color="#b9d6c9"
            metalness={0}
            roughness={1}
            resolution={512}
            blur={[140, 40]}
            mixBlur={0.8}
            mixStrength={0.75}
            mirror={0.985}
          />
        ) : (
          <meshStandardMaterial color="#07130f" roughness={0.8} metalness={0.3} />
        )}
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, z]} material={grid}>
        <planeGeometry args={[400, 400]} />
      </mesh>
    </>
  );
}

/** Poeira de luz: é ela que dá a sensação de velocidade. */
function Dust({ length }: { length: number }) {
  const geometry = useMemo(() => {
    const n = 90 * (length + 2);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (noise(i + 0.11) - 0.5) * 34;
      a[i * 3 + 1] = 0.3 + noise(i + 0.37) * 13;
      a[i * 3 + 2] = GAP * 1.5 - noise(i + 0.73) * (length + 2.5) * GAP;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(a, 3));
    return g;
  }, [length]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={halo()} color={palette.mint} size={0.13} transparent opacity={0.75} depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}

/** Brilho da cidade no horizonte, subindo até o escuro. */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#030807');
    g.addColorStop(0.3, '#06140f');
    g.addColorStop(0.47, '#0d3427');
    g.addColorStop(0.53, '#0a261d');
    g.addColorStop(0.62, NIGHT);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 512);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A lua é uma moeda: fica sempre no horizonte, à frente de quem voa. */
function CoinMoon() {
  const ref = useRef<Group>(null);
  const { geometry, materials } = coinAssets();
  const clear = useMemo(
    () =>
      materials.map((m) => {
        const c: MeshStandardMaterial = m.clone();
        c.fog = false;
        return c;
      }),
    [materials],
  );
  useEffect(() => () => clear.forEach((m) => m.dispose()), [clear]);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.position.set(camera.position.x + 25, camera.position.y + 61, camera.position.z - 170);
    ref.current.rotation.y = Math.sin(clock.value * 0.22) * 0.55 - 0.15;
  });
  return (
    <group ref={ref}>
      <sprite scale={[95, 95, 1]} position={[0, 0, -4]}>
        <spriteMaterial map={halo()} color={palette.gold} transparent opacity={0.4} depthWrite={false} fog={false} blending={AdditiveBlending} />
      </sprite>
      <mesh rotation={[Math.PI / 2, Math.PI / 2, 0]} scale={27} geometry={geometry} material={clear} dispose={null} />
    </group>
  );
}

/* ───────────────────────── Câmera ───────────────────────── */

/** Mola amortecida: acelera e freia suave, sem passar do ponto. */
function smoothDamp(from: number, to: number, v: { v: number }, time: number, dt: number) {
  const w = 2 / time;
  const x = w * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const d = from - to;
  const k = (v.v + w * d) * dt;
  v.v = (v.v - w * k) * e;
  return to + (d + k) * e;
}

function Pilot({ route, stop, progress, still }: { route: Route; stop: number; progress: RefObject<number>; still: boolean }) {
  const { scene, camera, size, invalidate } = useThree();
  const speed = useRef({ v: 0 });
  const mouse = useRef({ x: 0, y: 0 });
  const v = useMemo(() => ({ pos: new Vector3(), look: new Vector3(), farPos: new Vector3(), farLook: new Vector3() }), []);
  const sceneFog = useMemo(() => new Fog(NIGHT, 14, 62), []);

  useEffect(() => {
    scene.fog = sceneFog;
    const sky = skyTexture();
    scene.background = sky;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      sky.dispose();
    };
  }, [scene, sceneFog]);

  // Com as animações pausadas a cena só desenha quando algo muda.
  useEffect(() => invalidate(), [stop, still, invalidate]);

  useFrame((state, dt) => {
    const step = Math.min(dt, 0.05);
    if (!still) clock.value += step;
    progress.current = still ? stop : smoothDamp(progress.current, stop, speed.current, 1.15, step);
    const t = progress.current;
    const n = route.count;
    const aspect = size.width / size.height;
    // tela em pé: recua, para as duas torres caberem
    const back = aspect < 0.8 ? 1.12 : 0.78;

    route.at(Math.min(t, n - 1) - back, v.pos);
    route.at(Math.min(t, n - 1) + 0.35, v.look);
    v.pos.y += 2.1;
    v.look.y += 1.75;

    // vista final: de lado e do alto, com o ano inteiro no quadro
    const k = MathUtils.smootherstep(t, n - 1, n);
    const span = (n - 1) * GAP + 12;
    const fit = Math.max(1, 1.25 / aspect);
    const mid = -((n - 1) * GAP) / 2;
    v.farPos.set((span * 0.44 + 7) * fit, (span * 0.2 + 7) * fit, mid + (span * 0.3 + 7) * fit);
    // o cartão com os números ocupa o canto de baixo: a cidade sobe e vai para a direita
    v.farLook.set(0, -span * 0.035, mid + span * 0.11);
    if (aspect < 0.8) {
      // tela em pé: olha o ano no sentido do comprimento, de janeiro para o fundo
      v.farPos.set(span * 0.16 + 5, span * 0.36 + 9, span * 0.2 + 12);
      v.farLook.set(0, -span * 0.12, mid + span * 0.12);
    }
    v.pos.lerp(v.farPos, k);
    v.look.lerp(v.farLook, k);

    const drift = still ? 0 : Math.sin(clock.value * 0.4) * 0.12;
    const cam = state.camera;
    cam.position.x = v.pos.x + (still ? 0 : mouse.current.x * 0.7) * (1 + k * 3);
    cam.position.y = v.pos.y + drift - (still ? 0 : mouse.current.y * 0.35) * (1 + k * 3);
    cam.position.z = v.pos.z;
    cam.lookAt(v.look);
    // inclina na curva, como um avião
    if (!still) cam.rotateZ(MathUtils.clamp((v.pos.x - v.look.x) * 0.05, -0.12, 0.12) * (1 - k));

    fog.near.value = sceneFog.near = MathUtils.lerp(14, v.farPos.length() * 0.9 + 10, k);
    fog.far.value = sceneFog.far = MathUtils.lerp(62, v.farPos.length() + span + 40, k);
  });

  useEffect(() => {
    // o ângulo muda com o formato da tela, não a cada quadro
    if ('fov' in camera) {
      camera.fov = size.width / size.height < 0.8 ? 62 : 54;
      camera.updateProjectionMatrix();
    }
  }, [camera, size]);
  return null;
}

export default function YearFlightScene({ flight, stop, className }: { flight: Flight; stop: number; className?: string }) {
  const still = useReducedMotion();
  const route = useMemo(() => makeRoute(flight.stops), [flight]);
  const progress = useRef(-1);
  const n = flight.stops.length;
  const max = Math.max(1, ...flight.stops.flatMap((s) => [s.income, s.expense]));
  const maxLeft = Math.max(1, ...flight.stops.map((s) => s.left));
  const [reflective] = useState(() => window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches);

  return (
    <SceneCanvas alwaysOn className={className} shadows={false} dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ position: [0, 3, 24], fov: 54, near: 0.1, far: 600 }}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[6, 12, 8]} intensity={1.3} color="#dff7ea" />
      <directionalLight position={[-8, 5, -6]} intensity={0.8} color={GREEN} />
      <Pilot route={route} stop={stop} progress={progress} still={still} />
      <Ground length={n} reflective={reflective} />
      <Skyline length={n} progress={progress} />
      <Dust length={n} />
      <CoinMoon />
      <Road route={route} />
      {flight.stops.map((s, i) => (
        <group key={s.month}>
          <Tower value={s.income} max={max} side={-1} index={i} z={-i * GAP} progress={progress} still={still} />
          <Tower value={s.expense} max={max} side={1} index={i} z={-i * GAP} progress={progress} still={still} />
          <Gate stop={s} index={i} route={route} maxLeft={maxLeft} best={flight.best?.month === s.month} progress={progress} />
        </group>
      ))}
    </SceneCanvas>
  );
}
