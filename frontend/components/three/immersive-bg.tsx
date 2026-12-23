'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { usePathname } from 'next/navigation';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, MathUtils, Object3D, ShaderMaterial, Vector3, Vector4, type Group } from 'three';
import { useSceneStore } from '@/stores/scene-store';
import { onMoneyPulse, type MoneyPulse } from '@/utils/money-pulse';
import { coinAssets } from './finance-objects';
import { palette } from './palette';
import { useReducedMotion } from './stage';
import { useDarkTheme } from './tech';

/*
 * Fundo vivo das telas internas: uma malha de pontos no horizonte, com pulsos
 * de luz correndo por ela (os dados chegando), e poucas moedas brotando dela.
 * Ela responde a quem usa:
 *  - o relevo muda de forma conforme a tela (ver SHAPES);
 *  - o chão se ergue e acende sob o mouse, e o clique solta uma onda;
 *  - lançamento salvo (utils/money-pulse.ts): na entrada, moedas caem e a
 *    malha ondula em verde; na saída, moedas partem e a onda é coral. Só nesse
 *    instante o desenho passa para a frente do conteúdo, sem pegar cliques.
 * NÃO segue a rolagem: o conteúdo passa por cima de um fundo parado. Quando a
 * câmera perseguia a página, o fundo balançava e seguia andando depois dela parar.
 *
 * Custo controlado: três chamadas de desenho (a malha é calculada na placa de
 * vídeo; as moedas são InstancedMesh), até 60 quadros por segundo e pausa com
 * a aba oculta ou coberta. No celular nem é baixado (ver lazy.tsx).
 */

const FPS = 60;
const COINS = 7;
// faixa em que as moedas vivem, a partir do centro da câmera: a metade de baixo
// da tela. Mais para cima elas passavam por trás dos números do topo.
const BOTTOM = -6.5;
const TOP = -0.8;
/** Altura média da malha. */
const FLOOR = -3.7;

/** Relevo de cada tela, pelo primeiro trecho do endereço. O que não está aqui usa as ondas (0). */
const SHAPES: Record<string, number> = {
  transactions: 1, // correntes que vão e voltam
  import: 1,
  accounts: 2, // patamares
  cards: 3, // dois cartões em relevo
  'recurring-bills': 4, // anéis: o que se repete
  calendar: 4,
  goals: 5, // uma montanha
  investments: 6, // subida
  projection: 6,
  reports: 7, // colunas
  budgets: 7,
  summary: 7,
};

/* ───────────────────────── Estado vivo ───────────────────────── */

const WAVES = 4;
const EMERALD = new Color(palette.emeraldLight);
const CORAL = new Color('#f08a70');

type Live = {
  /** Onde o mouse toca a malha, e quanto (0 a 1). */
  touch: { x: number; z: number; k: number };
  /** x, z, idade em segundos, força. */
  waves: Vector4[];
  waveColors: Color[];
  next: number;
  /** Brilho do desenho de sempre: apaga enquanto o aviso de lançamento está na frente. */
  base: number;
  event: { kind: MoneyPulse; t: number; launched: number } | null;
};

const createLive = (): Live => ({
  touch: { x: 0, z: -6, k: 0 },
  waves: Array.from({ length: WAVES }, () => new Vector4(0, 0, 99, 0)),
  waveColors: Array.from({ length: WAVES }, () => EMERALD.clone()),
  next: 0,
  base: 1,
  event: null,
});

function launchWave(live: Live, x: number, z: number, strength: number, color: Color) {
  live.waves[live.next].set(x, z, 0, strength);
  live.waveColors[live.next].copy(color);
  live.next = (live.next + 1) % WAVES;
}

/** Dispara até 60 quadros por segundo enquanto a aba está visível (o Canvas fica em modo "demand"). */
function Ticker({ running }: { running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || t - last < 1000 / FPS - 2) return;
      last = t;
      invalidate();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, invalidate]);
  return null;
}

/* ───────────────────────── Malha de dados ───────────────────────── */

const COLS = 150;
const ROWS = 50;

const meshVertex = /* glsl */ `
  uniform float uTime, uScale, uFrom, uTo, uMorph, uReveal;
  uniform vec3 uTouch;
  uniform vec4 uWaves[${WAVES}];
  uniform vec3 uWaveColors[${WAVES}];
  varying float vAlpha, vPulse, vGlow, vTouch;
  varying vec3 vWaveColor;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  float waves(vec2 q) {
    return sin(q.x * 0.34 + uTime * 0.32) * 0.5
         + sin(q.y * 0.46 - uTime * 0.26) * 0.42
         + sin((q.x + q.y) * 0.8 + uTime * 0.5) * 0.14;
  }

  // retângulo de cantos redondos, girado: 1 dentro, 0 fora
  float slab(vec2 q, vec2 c, float turn, vec2 size) {
    q -= c;
    q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
    vec2 d = abs(q) - size + 0.7;
    return 1.0 - smoothstep(0.0, 0.5, length(max(d, 0.0)) - 0.7);
  }

  float shape(float id, vec2 q) {
    float w = waves(q);
    if (id < 0.5) return w;
    if (id < 1.5) {
      float lane = floor((q.y + 40.0) / 2.5);
      float way = mod(lane, 2.0) * 2.0 - 1.0;
      return sin(q.x * 0.42 + uTime * 0.7 * way + lane) * 0.42 + way * 0.42;
    }
    if (id < 2.5) {
      float h = sin(q.x * 0.3 + 0.6) + sin(q.y * 0.36 + 1.2) + sin(uTime * 0.15) * 0.25;
      return floor(h * 1.4 + 0.5) * 0.62;
    }
    if (id < 3.5) return w * 0.3 - 0.5 + slab(q, vec2(5.5, -7.0), 0.22, vec2(4.6, 2.9)) * 1.7 + slab(q, vec2(-7.5, -9.5), -0.3, vec2(4.6, 2.9)) * 1.2;
    if (id < 4.5) {
      float r = length(q - vec2(2.0, -8.5));
      return sin(r * 1.25 - uTime * 0.9) * 0.85 * exp(-r * 0.075) + w * 0.12;
    }
    if (id < 5.5) {
      vec2 d = (q - vec2(5.0, -10.5)) * vec2(0.8, 1.0);
      float peak = exp(-dot(d, d) / 15.0);
      float ridge = abs(sin(q.x * 0.9 + 0.4) * cos(q.y * 0.7));
      return peak * (4.3 - ridge * 1.1) + ridge * 0.35 + w * 0.22 - 0.5;
    }
    if (id < 6.5) {
      float t = (q.x + 21.0) / 42.0;
      return t * t * 4.2 + sin(q.x * 0.95 + uTime * 0.35) * 0.32 + sin(q.y * 0.5) * 0.25 - 1.2;
    }
    vec2 cell = floor(q / vec2(2.1, 3.0));
    vec2 f = fract(q / vec2(2.1, 3.0));
    float inside = step(0.16, f.x) * step(f.x, 0.84) * step(0.12, f.y) * step(f.y, 0.88);
    return inside * (0.3 + hash(cell) * 2.3 * (0.85 + 0.15 * sin(uTime * 0.6 + hash(cell.yx) * 6.28))) - 0.7;
  }

  void main() {
    vec3 p = position;
    vec2 q = p.xz;

    // a forma nova chega varrendo a malha da esquerda para a direita
    float sweep = smoothstep(0.0, 1.0, clamp(uMorph * 1.7 - (q.x + 21.0) / 42.0 * 0.7, 0.0, 1.0));
    p.y += mix(shape(uFrom, q), shape(uTo, q), sweep);
    vGlow = sweep * (1.0 - sweep) * 1.6;

    float touch = exp(-dot(q - uTouch.xy, q - uTouch.xy) / 5.0) * uTouch.z;
    p.y += touch * 0.95;
    vTouch = touch;

    vWaveColor = vec3(0.0);
    float glow = 0.0;
    for (int i = 0; i < ${WAVES}; i++) {
      float age = uWaves[i].z;
      if (age > 4.0) continue;
      float d = (length(q - uWaves[i].xy) - age * 9.0) / (0.8 + age * 0.35);
      float ring = exp(-d * d) * exp(-age * 0.9) * uWaves[i].w;
      p.y += ring * 1.2;
      vWaveColor += uWaveColors[i] * ring;
      glow += ring;
    }
    vWaveColor /= max(glow, 1e-3);

    // a malha se acende do centro para as pontas quando a tela abre
    float shown = smoothstep(0.0, 5.0, uReveal * 34.0 - length(q - vec2(0.0, -7.0)));
    p.y -= (1.0 - shown) * 1.6;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    // cada fileira tem o seu pulso, com velocidade e atraso próprios
    float lane = fract(sin(floor(position.z * 2.0) * 12.9898) * 43758.5453);
    float head = fract(position.x / 44.0 + 0.5 - uTime * (0.03 + lane * 0.05) + lane);
    vPulse = lane > 0.45 ? smoothstep(0.93, 1.0, head) : 0.0;

    float far = 1.0 - smoothstep(16.0, 31.0, -mv.z);
    float near = smoothstep(4.0, 9.0, -mv.z);
    vAlpha = far * near * (1.0 - smoothstep(14.0, 21.0, abs(position.x))) * shown;
    vGlow += glow;
    gl_PointSize = uScale * (0.05 + vPulse * 0.05 + min(vGlow, 1.0) * 0.045 + touch * 0.03) / -mv.z;
  }
`;

const meshFragment = /* glsl */ `
  uniform vec3 uColor, uPulse;
  uniform float uOpacity, uBase;
  varying float vAlpha, vPulse, vGlow, vTouch;
  varying vec3 vWaveColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float glow = min(vGlow, 1.0);
    float a = (uOpacity + vPulse * 0.55 + vTouch * 0.5) * uBase + glow * 0.8;
    a *= (1.0 - smoothstep(0.3, 0.5, d)) * vAlpha;
    if (a < 0.01) discard;
    vec3 c = mix(uColor, uPulse, max(vPulse, vTouch));
    // sem onda, o brilho que sobra é o da troca de forma: usa a cor do pulso
    vec3 lit = dot(vWaveColor, vec3(1.0)) > 0.05 ? vWaveColor : uPulse;
    gl_FragColor = vec4(mix(c, lit, glow), min(a, 1.0));
    #include <colorspace_fragment>
  }
`;

function DataMesh({ still, dark, shape, live }: { still: boolean; dark: boolean; shape: number; live: Live }) {
  const group = useRef<Group>(null);
  const height = useThree((s) => s.size.height * s.viewport.dpr);
  const clock = useRef(20);
  const reveal = useRef(0);
  const morph = useRef({ from: shape, to: shape, t: 1 });

  const geometry = useMemo(() => {
    const a = new Float32Array(COLS * ROWS * 3);
    for (let r = 0, i = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++, i += 3) {
        a[i] = (c / (COLS - 1) - 0.5) * 42;
        a[i + 2] = 2 - r * 0.46;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(a, 3));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: meshVertex,
        fragmentShader: meshFragment,
        uniforms: {
          uTime: { value: 20 },
          uScale: { value: 1000 },
          uFrom: { value: 0 },
          uTo: { value: 0 },
          uMorph: { value: 1 },
          uReveal: { value: 0 },
          uBase: { value: 1 },
          uTouch: { value: new Vector3() },
          uWaves: { value: live.waves },
          uWaveColors: { value: live.waveColors },
          uOpacity: { value: dark ? 0.42 : 0.3 },
          uColor: { value: new Color(palette.emeraldMid) },
          uPulse: { value: new Color(dark ? palette.mint : palette.emerald) },
        },
        transparent: true,
        depthWrite: false,
      }),
    [dark, live],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const m = morph.current;
    if (m.to === shape) return;
    // no meio de uma troca, parte da forma que já domina a malha
    morph.current = { from: m.t > 0.5 ? m.to : m.from, to: shape, t: 0 };
    invalidate();
  }, [shape, invalidate]);

  useFrame(({ camera }, dt) => {
    const step = Math.min(dt, 0.1);
    const u = material.uniforms;
    const m = morph.current;
    if (still) {
      m.t = 1;
      reveal.current = 1;
    } else {
      clock.current += step;
      reveal.current = Math.min(1, reveal.current + step / 1.8);
      m.t = Math.min(1, m.t + step / 1.5);
    }
    live.waves.forEach((w) => (w.z += step));
    u.uTime.value = clock.current;
    u.uScale.value = height;
    u.uFrom.value = m.from;
    u.uTo.value = m.to;
    u.uMorph.value = m.t;
    u.uReveal.value = reveal.current;
    u.uBase.value = live.base;
    u.uTouch.value.set(live.touch.x, live.touch.z, live.touch.k);
    // acompanha a câmera: o "chão" continua no rodapé da tela
    if (group.current) group.current.position.y = camera.position.y * 0.92 + FLOOR;
  });

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

/* ───────────────────────── Moedas ───────────────────────── */

type Seed = { x: number; y: number; z: number; s: number; rx: number; ry: number; vr: number; vy: number };

function Coins({ still, live }: { still: boolean; live: Live }) {
  const mesh = useRef<InstancedMesh>(null);
  const { geometry, materials } = coinAssets();
  // cópia translúcida: em telas sem card o texto passa por cima delas
  const faded = useMemo(
    () =>
      materials.map((m) => {
        const c = m.clone();
        c.transparent = true;
        c.opacity = 0.4;
        return c;
      }),
    [materials],
  );
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo<Seed[]>(
    () =>
      Array.from({ length: COINS }, (_, i) => ({
        x: -10 + ((i + 0.5) / COINS) * 20 + MathUtils.randFloatSpread(1.6),
        y: MathUtils.randFloat(BOTTOM, TOP),
        z: MathUtils.randFloat(-9, -4),
        s: MathUtils.randFloat(0.35, 0.65),
        rx: MathUtils.randFloatSpread(0.8),
        ry: Math.random() * Math.PI,
        vr: MathUtils.randFloat(0.3, 0.7) * (Math.random() < 0.5 ? -1 : 1),
        vy: MathUtils.randFloat(0.15, 0.35),
      })),
    [],
  );

  useFrame(({ camera }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const step = still ? 0 : Math.min(dt, 0.1);
    seeds.forEach((p, i) => {
      p.y += p.vy * step;
      if (p.y > TOP) p.y = BOTTOM;
      p.ry += p.vr * step;
      dummy.position.set(p.x, p.y + camera.position.y * 0.92, p.z);
      dummy.rotation.set(Math.PI / 2 + p.rx, 0, p.ry);
      // nasce e some encolhendo, em vez de aparecer do nada
      dummy.scale.setScalar(p.s * live.base * MathUtils.smoothstep(Math.min(p.y - BOTTOM, TOP - p.y), 0, 1.6));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, faded, COINS]} frustumCulled={false} dispose={null} />;
}

/* ───────────────────────── Lançamento salvo ───────────────────────── */

const BURST = 9;
// roteiro, em segundos: apaga o fundo, passa para a frente, moedas, onda, volta
const DIM = 0.15;
const FLIGHT = 0.8;
const BACK = 2.5;
const END = 3;

/** Moedas caindo (entrada) ou partindo (saída), e a onda que elas deixam na malha. */
function MoneyBurst({ live, layer }: { live: Live; layer: RefObject<HTMLDivElement | null> }) {
  const mesh = useRef<InstancedMesh>(null);
  const { geometry, materials } = coinAssets();
  const dummy = useMemo(() => new Object3D(), []);
  const coins = useMemo(
    () =>
      Array.from({ length: BURST }, (_, i) => ({
        x: -6.4 + (i / (BURST - 1)) * 12.8 + MathUtils.randFloatSpread(1),
        z: MathUtils.randFloat(-7, -3),
        delay: ((i * 5) % BURST) * 0.055,
        size: MathUtils.randFloat(0.55, 0.85),
        spin: MathUtils.randFloat(4, 8),
        tilt: MathUtils.randFloatSpread(1),
      })),
    [],
  );

  useEffect(() => {
    const el = layer.current;
    return () => {
      if (el) el.style.zIndex = '';
    };
  }, [layer]);

  useFrame((_, dt) => {
    const m = mesh.current;
    const e = live.event;
    if (!m) return;
    m.visible = !!e && e.kind !== 'move';
    if (!e) return;
    e.t += Math.min(dt, 0.1);
    const t = e.t - DIM;
    live.base = e.t < DIM ? 1 - e.t / DIM : MathUtils.smoothstep(e.t, BACK, END);
    if (layer.current) layer.current.style.zIndex = e.t > DIM && e.t < BACK ? '35' : '';

    const color = e.kind === 'out' ? CORAL : EMERALD;
    // três ondas: na entrada, quando as moedas batem; na saída, quando partem
    const hits = e.kind === 'in' ? [FLIGHT, FLIGHT + 0.16, FLIGHT + 0.32] : [0, 0.18, 0.36];
    while (e.launched < hits.length && t >= hits[e.launched]) {
      launchWave(live, [0, 6, -6][e.launched], -5 - e.launched, 0.9 - e.launched * 0.2, color);
      e.launched++;
    }

    coins.forEach((c, i) => {
      const k = MathUtils.clamp((t - c.delay) / FLIGHT, 0, 1);
      const y = e.kind === 'in' ? MathUtils.lerp(6.5, FLOOR, k * k) : MathUtils.lerp(FLOOR, 7, 1 - (1 - k) * (1 - k));
      dummy.position.set(c.x * (e.kind === 'out' ? 1 + k * 0.35 : 1), y, c.z);
      dummy.rotation.set(Math.PI / 2 + c.tilt, 0, 0);
      dummy.rotateZ(t * c.spin);
      dummy.scale.setScalar(k <= 0 || k >= 1 ? 0 : c.size * Math.min(1, k * 8, (1 - k) * 10));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;

    if (e.t >= END) {
      live.event = null;
      live.base = 1;
    }
  });

  return <instancedMesh ref={mesh} args={[geometry, materials, BURST]} visible={false} frustumCulled={false} dispose={null} />;
}

/* ───────────────────────── Câmera e ponteiro ───────────────────────── */

/** A câmera acompanha o mouse de leve (a rolagem não: ver o topo do arquivo) e o chão sente o ponteiro. */
function Rig({ still, live }: { still: boolean; live: Live }) {
  const pointer = useRef({ x: 0, y: 0, moved: false });
  const click = useRef(false);
  const ray = useMemo(() => new Vector3(), []);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1, moved: true };
    };
    const down = () => (click.current = true);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', down, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
    };
  }, []);
  useFrame(({ camera }, dt) => {
    const k = Math.min(dt, 0.1);
    const { x, y, moved } = pointer.current;
    camera.position.x = MathUtils.damp(camera.position.x, x * 0.8, 2.5, k);
    camera.position.y = MathUtils.damp(camera.position.y, -y * 0.5, 2.5, k);
    camera.lookAt(0, 0, -6);
    if (still) return;

    // onde a linha do olho até o mouse cruza o plano da malha
    ray.set(x, -y, 0.5).unproject(camera).sub(camera.position);
    const reach = ray.y < -1e-4 ? (camera.position.y * 0.92 + FLOOR - camera.position.y) / ray.y : -1;
    const hx = camera.position.x + ray.x * reach;
    const hz = camera.position.z + ray.z * reach;
    const hit = moved && reach > 0 && hz > -20 && hz < 3;
    const t = live.touch;
    if (hit) {
      t.x = MathUtils.damp(t.x, hx, 9, k);
      t.z = MathUtils.damp(t.z, hz, 9, k);
      if (click.current) launchWave(live, hx, hz, 0.55, EMERALD);
    }
    click.current = false;
    t.k = MathUtils.damp(t.k, hit ? 1 : 0, 4, k);
  });
  return null;
}

function Scene({ still, shape, live, layer }: { still: boolean; shape: number; live: Live; layer: RefObject<HTMLDivElement | null> }) {
  const dark = useDarkTheme();
  return (
    <>
      <ambientLight intensity={1.4} />
      <directionalLight position={[5, 8, 6]} intensity={2} />
      <directionalLight position={[-6, -2, 4]} intensity={1} color={palette.mint} />
      <Rig still={still} live={live} />
      <DataMesh still={still} dark={dark} shape={shape} live={live} />
      <Coins still={still} live={live} />
      <MoneyBurst live={live} layer={layer} />
    </>
  );
}

export default function ImmersiveBackground() {
  const still = useReducedMotion();
  const covered = useSceneStore((s) => s.covered);
  const shape = SHAPES[usePathname().split('/')[1]] ?? 0;
  const layer = useRef<HTMLDivElement>(null);
  const [live] = useState(createLive);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setOk(!!(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setOk(false);
    }
  }, []);

  useEffect(() => {
    if (still) return;
    return onMoneyPulse((kind) => {
      live.event = { kind, t: 0, launched: 0 };
    });
  }, [still, live]);

  if (!ok) return null;
  return (
    <div ref={layer} aria-hidden className="pointer-events-none fixed inset-0 -z-10 print:hidden">
      <Canvas
        frameloop="demand"
        resize={{ scroll: false }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        camera={{ position: [0, 0, 8], fov: 50 }}
        style={{ pointerEvents: 'none' }}
      >
        <Scene still={still} shape={shape} live={live} layer={layer} />
        <Ticker running={!still && !covered} />
      </Canvas>
    </div>
  );
}
