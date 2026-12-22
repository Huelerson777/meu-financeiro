'use client';

import { useMemo, useRef } from 'react';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { MathUtils, type Group, type Mesh } from 'three';
import { chartShades, palette } from './palette';
import { useCardBackTexture, useCardFrontTexture, useCoinFaceTexture } from './textures';

/*
 * Objetos financeiros do PouPay, modelados direto em código (geometrias
 * simples + texturas de canvas). Sem arquivo .glb para baixar: a cena inteira
 * pesa só o que o three.js já pesa.
 *
 * Todos aceitam `active` — quando true, o objeto faz a sua animação de
 * destaque (moeda cai no cofrinho, cartão vira, barras crescem...).
 */

type GroupProps = ThreeElements['group'];
type ObjectProps = GroupProps & { active?: boolean; still?: boolean };

const { damp } = MathUtils;

/* ───────────────────────── Moeda ───────────────────────── */

function CoinMesh({ castShadow = true }: { castShadow?: boolean }) {
  const face = useCoinFaceTexture();
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={castShadow}>
      <cylinderGeometry args={[0.5, 0.5, 0.09, 48]} />
      <meshStandardMaterial attach="material-0" color={palette.goldDeep} metalness={0.85} roughness={0.3} />
      <meshStandardMaterial attach="material-1" map={face} metalness={0.55} roughness={0.32} />
      <meshStandardMaterial attach="material-2" map={face} metalness={0.55} roughness={0.32} />
    </mesh>
  );
}

/** Moeda girando no próprio eixo. */
export function Coin({ spin = 0.8, still, ...props }: GroupProps & { spin?: number; still?: boolean }) {
  const inner = useRef<Group>(null);
  useFrame((_, dt) => {
    if (inner.current && !still) inner.current.rotation.y += dt * spin;
  });
  return (
    <group {...props}>
      <group ref={inner}>
        <CoinMesh />
      </group>
    </group>
  );
}

/** Pilha de moedas com uma moeda girando por cima (os "lançamentos"). */
export function CoinStack({ active, still, ...props }: ObjectProps) {
  const top = useRef<Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!top.current || still) return;
    t.current += dt;
    top.current.rotation.y += dt * (active ? 6 : 1.2);
    const lift = active ? 0.55 + Math.abs(Math.sin(t.current * 4)) * 0.25 : 0.62 + Math.sin(t.current * 1.6) * 0.06;
    top.current.position.y = damp(top.current.position.y, lift, 8, dt);
  });
  return (
    <group {...props}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[(i % 2) * 0.03 - 0.015, -0.32 + i * 0.095, 0]} rotation={[-Math.PI / 2, 0, i * 0.4]}>
          <CoinMesh />
        </group>
      ))}
      <group ref={top} position={[0, 0.62, 0]}>
        <CoinMesh />
      </group>
    </group>
  );
}

/* ───────────────────────── Cartão ───────────────────────── */

/** Cartão de crédito PouPay. Cada vez que `active` muda, ele dá uma volta inteira (frente → verso → frente). */
export function CreditCard3D({ active, still, ...props }: ObjectProps) {
  const inner = useRef<Group>(null);
  const front = useCardFrontTexture();
  const back = useCardBackTexture();
  const t = useRef(0);
  const turn = useRef(0);
  const last = useRef(active);
  useFrame((_, dt) => {
    if (!inner.current) return;
    t.current += dt;
    if (active !== last.current) {
      last.current = active;
      turn.current += Math.PI * 2;
    }
    inner.current.rotation.y = still ? 0 : damp(inner.current.rotation.y, turn.current, 2.6, dt);
    if (!still) inner.current.rotation.x = Math.sin(t.current * 0.9) * 0.08;
  });
  return (
    <group {...props}>
      <group ref={inner}>
        <RoundedBox args={[1.7, 1.07, 0.035]} radius={0.017} smoothness={3} castShadow>
          <meshPhysicalMaterial color={palette.emeraldDeep} roughness={0.4} clearcoat={1} clearcoatRoughness={0.25} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0185]}>
          <planeGeometry args={[1.7, 1.07]} />
          <meshPhysicalMaterial map={front} transparent alphaTest={0.5} roughness={0.32} clearcoat={1} clearcoatRoughness={0.15} />
        </mesh>
        <mesh position={[0, 0, -0.0185]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.7, 1.07]} />
          <meshStandardMaterial map={back} transparent alphaTest={0.5} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ───────────────────────── Cofrinho ───────────────────────── */

/** Cofrinho esmeralda. `active` faz moedas caírem pela fenda, em ciclo. */
export function PiggyBank({ active, still, ...props }: ObjectProps) {
  const body = useRef<Group>(null);
  const coin = useRef<Group>(null);
  const t = useRef(0);

  useFrame((_, dt) => {
    if (still) return;
    t.current += dt;
    const cycle = (t.current % 1.4) / 1.4; // 0..1 a cada 1,4 s
    if (coin.current) {
      coin.current.visible = !!active && cycle < 0.62;
      coin.current.position.y = 1.7 - cycle * 1.6; // cai até sumir na fenda
      coin.current.rotation.y = cycle * 1.2;
    }
    if (body.current) {
      // "engole" a moeda: achatadinha rápida quando ela entra
      const squash = active && cycle > 0.6 && cycle < 0.8 ? Math.sin(((cycle - 0.6) / 0.2) * Math.PI) * 0.06 : 0;
      body.current.scale.y = damp(body.current.scale.y, 1 - squash, 20, dt);
      body.current.scale.x = damp(body.current.scale.x, 1 + squash * 0.6, 20, dt);
      body.current.rotation.z = Math.sin(t.current * 1.3) * 0.03;
    }
  });

  const skin = (
    <meshPhysicalMaterial color={palette.emeraldMid} roughness={0.28} clearcoat={1} clearcoatRoughness={0.12} sheen={0.4} />
  );
  const dark = <meshStandardMaterial color={palette.ink} roughness={0.4} />;

  return (
    <group {...props}>
      <group ref={body}>
        {/* corpo */}
        <mesh scale={[1.15, 0.95, 0.95]} castShadow>
          <sphereGeometry args={[0.75, 48, 32]} />
          {skin}
        </mesh>
        {/* focinho */}
        <mesh position={[0.86, -0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.25, 0.27, 0.2, 32]} />
          <meshPhysicalMaterial color={palette.emeraldLight} roughness={0.3} clearcoat={1} />
        </mesh>
        {[-0.08, 0.08].map((z) => (
          <mesh key={z} position={[0.965, -0.02, z]}>
            <sphereGeometry args={[0.045, 16, 12]} />
            {dark}
          </mesh>
        ))}
        {/* olhos */}
        {[-0.27, 0.27].map((z) => (
          <mesh key={z} position={[0.62, 0.27, z]}>
            <sphereGeometry args={[0.06, 16, 12]} />
            {dark}
          </mesh>
        ))}
        {/* orelhas */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0.42, 0.66, 0.3 * s]} rotation={[0.35 * s, 0, -0.35]} castShadow>
            <coneGeometry args={[0.17, 0.3, 24]} />
            {skin}
          </mesh>
        ))}
        {/* patas */}
        {[
          [0.45, 0.32],
          [0.45, -0.32],
          [-0.45, 0.32],
          [-0.45, -0.32],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, -0.68, z]} castShadow>
            <cylinderGeometry args={[0.14, 0.12, 0.34, 20]} />
            {skin}
          </mesh>
        ))}
        {/* rabinho */}
        <mesh position={[-0.88, 0.12, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.09, 0.03, 10, 24]} />
          {skin}
        </mesh>
        {/* fenda */}
        <mesh position={[0, 0.712, 0]}>
          <boxGeometry args={[0.38, 0.03, 0.07]} />
          {dark}
        </mesh>
      </group>
      <group ref={coin} visible={false} position={[0, 1.7, 0]} scale={0.55}>
        <CoinMesh castShadow={false} />
      </group>
    </group>
  );
}

/* ───────────────────────── Barras ───────────────────────── */

const barHeights = [0.55, 0.85, 0.65, 1.1, 1.45];

function Bar({ x, height, color, grow }: { x: number; height: number; color: string; grow: React.RefObject<number> }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    if (!ref.current) return;
    const s = Math.max(grow.current, 0.02);
    ref.current.scale.y = s;
    ref.current.position.y = (height * s) / 2 + 0.04;
  });
  return (
    <mesh ref={ref} position={[x, height / 2, 0]} castShadow>
      <boxGeometry args={[0.3, height, 0.3]} />
      <meshPhysicalMaterial color={color} roughness={0.3} clearcoat={0.8} />
    </mesh>
  );
}

/** Gráfico de barras do fluxo de caixa. `active` faz as barras crescerem de novo. */
export function BarChart3D({ active, still, ...props }: ObjectProps) {
  const grow = useRef(still ? 1 : 0);
  const wasActive = useRef(active);
  useFrame((_, dt) => {
    if (active && !wasActive.current) grow.current = 0.05; // recomeça ao ser selecionado
    wasActive.current = active;
    grow.current = still ? 1 : damp(grow.current, 1, 3, dt);
  });
  return (
    <group {...props}>
      <RoundedBox args={[2.5, 0.08, 0.9]} radius={0.04} smoothness={3} receiveShadow>
        <meshStandardMaterial color={palette.paper} roughness={0.7} />
      </RoundedBox>
      {barHeights.map((h, i) => (
        <Bar key={i} x={-0.96 + i * 0.48} height={h} color={i === barHeights.length - 1 ? palette.gold : chartShades[i % 3]} grow={grow} />
      ))}
    </group>
  );
}

/* ───────────────────────── Rosca de categorias ───────────────────────── */

const slices = [38, 27, 14, 11, 10];

/** Rosca de categorias. `active` separa as fatias e gira a rosca. */
export function DonutChart3D({ active, still, ...props }: ObjectProps) {
  const spin = useRef<Group>(null);
  const parts = useRef<(Group | null)[]>([]);

  const segments = useMemo(() => {
    let start = 0;
    return slices.map((pct, i) => {
      const arc = (pct / 100) * Math.PI * 2;
      const seg = { start, arc, mid: start + arc / 2, color: chartShades[i] };
      start += arc;
      return seg;
    });
  }, []);

  useFrame((_, dt) => {
    if (spin.current && !still) spin.current.rotation.z += dt * (active ? 0.9 : 0.25);
    parts.current.forEach((g, i) => {
      if (!g) return;
      const out = active ? 0.13 : 0;
      const { mid } = segments[i];
      g.position.x = damp(g.position.x, Math.cos(mid) * out, 6, dt);
      g.position.y = damp(g.position.y, Math.sin(mid) * out, 6, dt);
    });
  });

  return (
    <group {...props}>
      <group ref={spin}>
        {segments.map((s, i) => (
          <group
            key={i}
            ref={(el) => {
              parts.current[i] = el;
            }}
          >
            <mesh rotation={[0, 0, s.start + 0.015]} castShadow>
              <torusGeometry args={[0.68, 0.24, 20, Math.max(8, Math.round(64 * (s.arc / (Math.PI * 2))) + 4), s.arc - 0.03]} />
              <meshPhysicalMaterial color={s.color} roughness={0.3} clearcoat={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
