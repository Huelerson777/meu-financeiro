'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Color, Fog, InstancedMesh, MathUtils, Object3D, type Points } from 'three';
import { useCoinFaceTexture } from './textures';
import { palette } from './palette';
import { useReducedMotion } from './stage';

/*
 * Fundo vivo das telas internas: moedas e partículas flutuando em várias
 * profundidades, com neblina na cor do tema (as do fundo somem no papel /
 * no escuro). Segue o mouse e a rolagem com um leve parallax.
 *
 * Custo controlado: uma InstancedMesh só (uma chamada de desenho para todas
 * as moedas), 30 quadros por segundo, pausa com a aba oculta, e menos
 * moedas no celular.
 */

const FPS = 30;

function themeColor() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--background').trim(); // "40 28% 96%"
  const [h, s, l] = raw.split(/\s+/).map((v) => parseFloat(v));
  const c = new Color();
  if ([h, s, l].every((n) => Number.isFinite(n))) c.setHSL(h / 360, s / 100, l / 100);
  return c;
}

function useThemeFog() {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const apply = () => {
      const color = themeColor();
      scene.fog = new Fog(color, 5, 20);
      invalidate();
    };
    apply();
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => mo.disconnect();
  }, [scene, invalidate]);
}

/** Dispara quadros a 30 fps enquanto a aba está visível (o Canvas fica em modo "demand"). */
function Ticker({ running }: { running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || t - last < 1000 / FPS) return;
      last = t;
      invalidate();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, invalidate]);
  return null;
}

type Seed = { x: number; y: number; z: number; s: number; rx: number; ry: number; vr: number; vy: number };

function Coins({ count, still }: { count: number; still: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const face = useCoinFaceTexture();
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo<Seed[]>(
    () =>
      Array.from({ length: count }, () => ({
        // espalha mais pelas bordas e pelo fundo, deixando o miolo (onde fica o texto) mais livre
        x: (Math.random() < 0.5 ? -1 : 1) * MathUtils.randFloat(4.5, 13),
        y: MathUtils.randFloat(-9, 9),
        z: MathUtils.randFloat(-16, -3),
        s: MathUtils.randFloat(0.18, 0.38),
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        vr: MathUtils.randFloat(0.2, 0.7) * (Math.random() < 0.5 ? -1 : 1),
        vy: MathUtils.randFloat(0.15, 0.4),
      })),
    [count],
  );

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const step = still ? 0 : Math.min(dt, 0.1);
    seeds.forEach((p, i) => {
      p.y += p.vy * step;
      if (p.y > 10) p.y = -10;
      p.rx += p.vr * step * 0.6;
      p.ry += p.vr * step;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <cylinderGeometry args={[1, 1, 0.16, 40]} />
      <meshStandardMaterial attach="material-0" color={palette.goldDeep} metalness={0.85} roughness={0.3} />
      <meshStandardMaterial attach="material-1" map={face} metalness={0.55} roughness={0.32} />
      <meshStandardMaterial attach="material-2" map={face} metalness={0.55} roughness={0.32} />
    </instancedMesh>
  );
}

function Dust({ count, still }: { count: number; still: boolean }) {
  const ref = useRef<Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = MathUtils.randFloatSpread(28);
      a[i * 3 + 1] = MathUtils.randFloatSpread(20);
      a[i * 3 + 2] = MathUtils.randFloat(-14, 2);
    }
    return a;
  }, [count]);
  useFrame((_, dt) => {
    if (ref.current && !still) ref.current.rotation.y += Math.min(dt, 0.1) * 0.015;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.07} color={palette.emeraldLight} transparent opacity={0.55} sizeAttenuation depthWrite={false} />
    </points>
  );
}

/** Câmera acompanha mouse e rolagem — o fundo "anda" mais devagar que a página. */
function Rig() {
  const pointer = useRef({ x: 0, y: 0 });
  const scroll = useRef(0);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onScroll = () => {
      scroll.current = window.scrollY;
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  useFrame(({ camera }, dt) => {
    const k = Math.min(dt, 0.1);
    camera.position.x = MathUtils.damp(camera.position.x, pointer.current.x * 0.8, 2.5, k);
    camera.position.y = MathUtils.damp(camera.position.y, -pointer.current.y * 0.5 - scroll.current * 0.004, 2.5, k);
    camera.lookAt(0, -scroll.current * 0.004, -6);
  });
  return null;
}

function Scene({ count, still }: { count: number; still: boolean }) {
  useThemeFog();
  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 8, 6]} intensity={1.6} />
      <directionalLight position={[-6, -2, 2]} intensity={0.6} color={palette.mint} />
      <Coins count={count} still={still} />
      <Dust count={count * 4} still={still} />
      <Rig />
    </>
  );
}

export default function ImmersiveBackground() {
  const still = useReducedMotion();
  const [count, setCount] = useState(0);
  useEffect(() => {
    const small = window.matchMedia('(max-width: 768px)').matches;
    let ok = false;
    try {
      const c = document.createElement('canvas');
      ok = !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      ok = false;
    }
    setCount(ok ? (small ? 10 : 24) : 0);
  }, []);
  if (!count) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 print:hidden">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        camera={{ position: [0, 0, 8], fov: 50 }}
      >
        <Scene count={count} still={still} />
        <Ticker running={!still} />
      </Canvas>
    </div>
  );
}
