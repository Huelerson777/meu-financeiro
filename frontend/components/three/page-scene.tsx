'use client';

import { Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Float, PresentationControls } from '@react-three/drei';
import { MathUtils, QuadraticBezierCurve3, Vector3, type Group } from 'three';
import { BarChart3D, CoinMesh, CreditCard3D, DonutChart3D } from './finance-objects';
import { Model, type ModelName } from './models';
import { palette } from './palette';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase } from './tech';

/*
 * O objeto 3D de cada tela do app, ao lado do título. Todos:
 *  - flutuam e podem ser girados arrastando;
 *  - ao clicar, dão um pulo com giro e soltam uma chuva de moedas.
 * Os modelos vêm do Blender (models.tsx); cartão, barras e rosca são feitos em código.
 */

export type PageKind =
  | 'home'
  | 'transactions'
  | 'accounts'
  | 'cards'
  | 'recurring'
  | 'budgets'
  | 'goals'
  | 'investments'
  | 'projection'
  | 'reports'
  | 'summary'
  | 'openFinance'
  | 'settings'
  | 'import';

const { damp } = MathUtils;

/* ───────────────────────── Interação comum ───────────────────────── */

function Pop({ children, onPop }: { children: ReactNode; onPop: () => void }) {
  const ref = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  const jump = useRef(0); // 1 → 0 durante o pulo
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    jump.current = Math.max(0, jump.current - dt * 1.6);
    const j = jump.current;
    // pulo baixo: a cena é pequena e a barra do topo cobre a borda de cima
    g.position.y = Math.sin(j * Math.PI) * 0.28;
    g.rotation.y = (1 - j) * Math.PI * 2 * (j > 0 ? 1 : 0);
    const s = damp(g.scale.x, hovered ? 1.08 : 1, 10, dt);
    g.scale.setScalar(s);
  });
  return (
    <group
      ref={ref}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = '';
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (jump.current <= 0) jump.current = 1;
        onPop();
      }}
    >
      {children}
    </group>
  );
}

/**
 * Moedas que espirram do objeto e caem girando. A cena ao lado do título é
 * baixa (~1,3 unidade acima do centro fica visível, e a barra do topo cobre
 * a faixa de cima), então o arco é baixo e aberto para os lados — com vy de
 * 3–4,4 as moedas sumiam pelo topo e quase não se viam.
 */
function CoinBurst({ burst }: { burst: number }) {
  const coins = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        vx: Math.cos((i / 7) * Math.PI * 2) * MathUtils.randFloat(1.4, 2.2),
        vz: Math.sin((i / 7) * Math.PI * 2) * MathUtils.randFloat(0.4, 0.9),
        vy: MathUtils.randFloat(2.2, 3), // pico de 0,5–0,9 acima do objeto
        spin: MathUtils.randFloat(6, 12),
      })),
    // nova leva a cada clique
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst],
  );
  const refs = useRef<(Group | null)[]>([]);
  const t = useRef(0);
  const last = useRef(burst);
  if (last.current !== burst) {
    last.current = burst;
    t.current = 0;
  }
  useFrame((_, dt) => {
    if (!burst) return;
    t.current += dt;
    const time = t.current;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const c = coins[i];
      g.visible = time < 1.6;
      g.position.set(c.vx * time, c.vy * time - 4.9 * time * time, c.vz * time);
      g.rotation.set(time * c.spin, time * c.spin * 0.6, 0);
      g.scale.setScalar(Math.max(0, 1 - time / 1.6) * 0.32);
    });
  });
  if (!burst) return null;
  return (
    <>
      {coins.map((_, i) => (
        <group
          key={`${burst}-${i}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          visible={false}
        >
          <CoinMesh size={1.6} />
        </group>
      ))}
    </>
  );
}

/** Moeda que percorre uma curva em loop (entrando ou saindo de algo). */
function FlowCoin({ from, mid, to, offset, speed = 0.45 }: { from: Vector3; mid: Vector3; to: Vector3; offset: number; speed?: number }) {
  const ref = useRef<Group>(null);
  const curve = useMemo(() => new QuadraticBezierCurve3(from, mid, to), [from, mid, to]);
  const t = useRef(offset);
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.current = (t.current + dt * speed) % 1;
    const p = curve.getPoint(t.current);
    ref.current.position.copy(p);
    ref.current.rotation.y += dt * 4;
    const fade = Math.sin(t.current * Math.PI);
    ref.current.scale.setScalar(0.12 + fade * 0.2);
  });
  return (
    <group ref={ref}>
      <CoinMesh size={1.4} />
    </group>
  );
}

function Orbit({ radius = 1.6, count = 3, speed = 0.6, y = 0, size = 0.45 }: { radius?: number; count?: number; speed?: number; y?: number; size?: number }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * speed;
  });
  return (
    <group ref={ref} position={[0, y, 0]}>
      {Array.from({ length: count }).map((_, i) => {
        const a = (i / count) * Math.PI * 2;
        return <CoinMesh key={i} size={size} position={[Math.cos(a) * radius, Math.sin(a * 2) * 0.2, Math.sin(a) * radius]} />;
      })}
    </group>
  );
}

/** Algo girando sozinho no próprio eixo. */
function Spin({ speed, axis = 'y', children, ...props }: { speed: number; axis?: 'x' | 'y' | 'z'; children: ReactNode; position?: [number, number, number] }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation[axis] += dt * speed;
  });
  return (
    <group ref={ref} {...props}>
      {children}
    </group>
  );
}

/* ───────────────────────── Cenas por tela ───────────────────────── */

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function Main({ kind, active }: { kind: PageKind; active: boolean }) {
  switch (kind) {
    case 'home':
      return (
        <>
          <Model name="piggy" size={2.3} rotation={[0, -0.7, 0]} />
          <Orbit radius={1.7} count={3} speed={0.5} y={0.3} />
        </>
      );
    case 'transactions':
      return (
        <>
          <Model name="wallet" size={2.1} rotation={[0, -0.35, 0]} />
          {/* entra pela direita, sai pela esquerda */}
          {[0, 0.33, 0.66].map((o) => (
            <FlowCoin key={`in${o}`} from={v(2.6, 1.4, 0.4)} mid={v(1.4, 1.8, 0.6)} to={v(0.2, 0.4, 0.2)} offset={o} />
          ))}
          {[0.15, 0.5, 0.85].map((o) => (
            <FlowCoin key={`out${o}`} from={v(-0.2, 0.4, 0.2)} mid={v(-1.4, 1.6, 0.6)} to={v(-2.6, -0.6, 0.4)} offset={o} speed={0.38} />
          ))}
        </>
      );
    case 'import':
      return (
        <>
          <Model name="wallet" size={2.1} rotation={[0, 0.35, 0]} />
          {[0, 0.25, 0.5, 0.75].map((o) => (
            <FlowCoin key={o} from={v(0, 2.6, 0.3)} mid={v(0.6, 1.6, 0.6)} to={v(0, 0.5, 0.2)} offset={o} speed={0.55} />
          ))}
        </>
      );
    case 'accounts':
      return (
        <>
          <Model name="bank" size={2.4} rotation={[0, -0.4, 0]} />
          <Orbit radius={1.8} count={4} speed={0.45} y={0.2} size={0.4} />
        </>
      );
    case 'cards':
      return (
        <>
          <CreditCard3D active={active} rotation={[0.2, -0.4, 0.06]} scale={1.3} />
          <Orbit radius={1.5} count={2} speed={0.7} y={-0.2} size={0.4} />
        </>
      );
    case 'recurring':
      return (
        <>
          <Model name="calendar" size={2.1} rotation={[0, -0.35, 0]} />
          <Orbit radius={1.55} count={1} speed={1.1} y={0.2} size={0.5} />
        </>
      );
    case 'budgets':
      return <Model name="jar" size={2.05} rotation={[0.1, -0.3, 0]} />;
    case 'goals':
      return (
        <>
          <Model name="piggy" size={2.3} rotation={[0, -0.7, 0]} />
          {[0, 0.5].map((o) => (
            <FlowCoin key={o} from={v(0.1, 2.4, 0)} mid={v(0.1, 1.8, 0)} to={v(0.1, 0.75, 0)} offset={o} speed={0.6} />
          ))}
        </>
      );
    case 'investments':
      return (
        <>
          <Model name="goldbars" size={2.2} position={[0, -0.35, 0]} rotation={[0.15, -0.5, 0]} />
          <Spin speed={0.6} position={[0.2, 0.62, 0.2]}>
            <Model name="arrow" size={1.35} />
          </Spin>
        </>
      );
    case 'projection':
      return (
        <>
          <Model name="arrow" size={2.3} position={[0, 0.2, 0]} rotation={[0, -0.3, 0]} />
          {[1, 2, 3].map((n, i) => (
            <group key={n} position={[-1 + i * 1, -0.7, 0.6]}>
              {Array.from({ length: n * 2 }).map((_, k) => (
                <CoinMesh key={k} size={0.5} position={[0, k * 0.09, 0]} rotation={[Math.PI / 2, 0, k * 0.6]} />
              ))}
            </group>
          ))}
        </>
      );
    case 'reports':
      return (
        <>
          <BarChart3D active={active} position={[0, -0.75, 0]} rotation={[0.3, -0.4, 0]} scale={0.95} />
          <Model name="arrow" size={1.4} position={[0.4, 0.75, 0.3]} rotation={[0, -0.3, 0]} />
        </>
      );
    case 'summary':
      return (
        <>
          <DonutChart3D active={active} rotation={[-0.45, 0, 0]} scale={1.2} />
          <Spin speed={1.2} position={[0, 0, 0.3]}>
            <CoinMesh size={0.7} />
          </Spin>
        </>
      );
    case 'openFinance':
      return (
        <>
          <Model name="bank" size={1.9} position={[-1.2, 0, 0]} rotation={[0, 0.3, 0]} />
          <Model name="safe" size={1.4} position={[1.35, -0.2, 0]} rotation={[0, -0.5, 0]} />
          {[0, 0.5].map((o) => (
            <FlowCoin key={o} from={v(-0.5, 0.4, 0.4)} mid={v(0.1, 1.4, 0.6)} to={v(0.8, 0.2, 0.4)} offset={o} speed={0.5} />
          ))}
        </>
      );
    case 'settings':
      return (
        <>
          <Spin speed={0.5} axis="z" position={[-0.45, 0.15, 0]}>
            <Model name="gear" size={2} />
          </Spin>
          {/* engrenagem menor girando ao contrário, "engrenando" */}
          <Spin speed={-0.85} axis="z" position={[1.15, -0.75, 0.1]}>
            <Model name="gear" size={1.2} />
          </Spin>
        </>
      );
  }
  return null;
}

function Scene({ kind }: { kind: PageKind }) {
  const still = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const [active, setActive] = useState(false);
  const float = still ? { speed: 0, floatIntensity: 0, rotationIntensity: 0 } : { speed: 1.5, floatIntensity: 0.5, rotationIntensity: 0.25 };
  return (
    <PresentationControls global={false} cursor={false} snap polar={[-0.25, 0.25]} azimuth={[-0.8, 0.8]}>
      {/* a escala deixa ~12px livres embaixo da base: no celular o subtítulo encosta na cena */}
      <group scale={0.88}>
        <Float {...float}>
          <Pop
            onPop={() => {
              setBurst((b) => b + 1);
              setActive((a) => !a);
            }}
          >
            <Suspense fallback={null}>
              <Main kind={kind} active={active} />
            </Suspense>
            {/* área de clique generosa */}
            <mesh visible={false}>
              <sphereGeometry args={[1.5, 10, 8]} />
            </mesh>
          </Pop>
        </Float>
        <HoloBase position={[0, -1, 0]} radius={1.2} />
        <CoinBurst burst={burst} />
      </group>
    </PresentationControls>
  );
}

export default function PageScene({ kind, className }: { kind: PageKind; className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0.4, 5.2], fov: 35 }} onPointerMissed={() => (document.body.style.cursor = '')}>
      <StudioLights shadows={false} />
      <hemisphereLight args={[palette.mint, palette.emeraldDeep, 0.35]} />
      <Scene kind={kind} />
    </SceneCanvas>
  );
}
