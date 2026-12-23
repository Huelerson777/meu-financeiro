'use client';

import { Suspense, useMemo, useRef } from 'react';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import {
  CylinderGeometry,
  ExtrudeGeometry,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  TorusGeometry,
  type Group,
  type Mesh,
} from 'three';
import { Model } from './models';
import { chartShades, palette } from './palette';
import { SlabMaterial, TechMaterial } from './tech';
import { coinFaceTexture, coinGlowTexture, useCardBackTexture, useCardFrontTexture, useCardGlowTexture } from './textures';

/*
 * Objetos financeiros do PouPay, modelados em código (geometrias simples +
 * texturas de canvas). A exceção é o cofrinho, que vem do Blender (models.tsx).
 *
 * Todos aceitam `active` — quando true, o objeto faz a sua animação de
 * destaque (moeda cai no cofrinho, cartão vira, barras crescem...).
 */

type GroupProps = ThreeElements['group'];
type ObjectProps = GroupProps & { active?: boolean; still?: boolean };

const { damp } = MathUtils;

/* ───────────────────────── Moeda ───────────────────────── */

// Materiais e geometria únicos para todas as moedas da página (são dezenas).
let coinParts: { geometry: CylinderGeometry; materials: MeshStandardMaterial[]; halo: TorusGeometry; led: MeshBasicMaterial } | null = null;

export function coinAssets() {
  if (!coinParts) {
    const face = () =>
      new MeshStandardMaterial({
        map: coinFaceTexture(),
        emissiveMap: coinGlowTexture(),
        emissive: '#ffffff',
        emissiveIntensity: 0.9,
        metalness: 0.5,
        roughness: 0.3,
      });
    coinParts = {
      geometry: new CylinderGeometry(0.5, 0.5, 0.09, 56),
      materials: [new MeshStandardMaterial({ color: '#e9b04a', metalness: 0.8, roughness: 0.25, emissive: '#5a3c0c', emissiveIntensity: 0.5 }), face(), face()],
      halo: new TorusGeometry(0.502, 0.011, 8, 56),
      led: new MeshBasicMaterial({ color: palette.emeraldLight }),
    };
  }
  return coinParts;
}

/** Moeda parada, de frente para a câmera: ouro na borda, miolo de grafite e um friso de luz. */
export function CoinMesh({ castShadow = true, size = 1, ...props }: GroupProps & { castShadow?: boolean; size?: number }) {
  const { geometry, materials, halo, led } = coinAssets();
  return (
    <group {...props}>
      <group scale={size}>
        <mesh rotation={[Math.PI / 2, Math.PI / 2, 0]} castShadow={castShadow} geometry={geometry} material={materials} dispose={null} />
        <mesh geometry={halo} material={led} dispose={null} />
      </group>
    </group>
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

function roundedCard(width: number, height: number, depth: number) {
  const r = 0.06; // o mesmo raio desenhado na textura (36 de 1024 px)
  const [x, y] = [width / 2, height / 2];
  const s = new Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -depth / 2);
}
let bodyGeometry: ExtrudeGeometry | undefined;
let edgeGeometry: ExtrudeGeometry | undefined;
const cardBody = () => (bodyGeometry ??= roundedCard(1.7, 1.07, 0.038));
const cardEdge = () => (edgeGeometry ??= roundedCard(1.712, 1.082, 0.01));

/** Cartão de crédito PouPay. Cada vez que `active` muda, ele dá uma volta inteira (frente → verso → frente). */
export function CreditCard3D({ active, still, ...props }: ObjectProps) {
  const inner = useRef<Group>(null);
  const front = useCardFrontTexture();
  const glow = useCardGlowTexture();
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
        {/* miolo de metal com os mesmos cantos da arte, e um friso de luz no meio da espessura */}
        <mesh geometry={cardBody()} castShadow dispose={null}>
          <TechMaterial color={palette.titanium} metalness={0.85} roughness={0.25} rim={0.5} scan={0} />
        </mesh>
        <mesh geometry={cardEdge()} dispose={null}>
          <meshBasicMaterial color={palette.emeraldLight} />
        </mesh>
        <mesh position={[0, 0, 0.0205]}>
          <planeGeometry args={[1.7, 1.07]} />
          <TechMaterial
            map={front}
            emissiveMap={glow}
            emissive="#ffffff"
            emissiveIntensity={0.55}
            transparent
            alphaTest={0.5}
            metalness={0.25}
            roughness={0.3}
            clearcoat={1}
            clearcoatRoughness={0.12}
            iridescence={0.35}
            rim={0.25}
            scan={0.45}
          />
        </mesh>
        {/* chip em relevo */}
        <group position={[-0.601, 0.068, 0.026]}>
          <RoundedBox args={[0.232, 0.172, 0.016]} radius={0.007} smoothness={2}>
            <meshStandardMaterial color="#f0c265" metalness={0.85} roughness={0.25} emissive="#5a3c0c" emissiveIntensity={0.4} />
          </RoundedBox>
          {[-0.03, 0.03].map((y) => (
            <mesh key={y} position={[0, y, 0.0085]}>
              <planeGeometry args={[0.232, 0.005]} />
              <meshBasicMaterial color="#6d4a10" />
            </mesh>
          ))}
          <mesh position={[0, 0, 0.0087]}>
            <planeGeometry args={[0.09, 0.09]} />
            <meshStandardMaterial color="#d9a441" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
        <mesh position={[0, 0, -0.0205]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.7, 1.07]} />
          <meshStandardMaterial map={back} transparent alphaTest={0.5} metalness={0.3} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

/* ───────────────────────── Cofrinho ───────────────────────── */

/** Cofrinho (modelo do Blender). `active` faz moedas caírem pela fenda, em ciclo. */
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

  return (
    <group {...props}>
      <group ref={body}>
        <Suspense fallback={null}>
          <Model name="piggy" size={2.05} />
        </Suspense>
      </group>
      <group ref={coin} visible={false} position={[0, 1.7, 0]}>
        <CoinMesh castShadow={false} size={0.55} />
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
      <TechMaterial color={color} top={height / 2} lines={9} lineStrength={0.25} rim={0.5} scan={0.3} />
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
        <SlabMaterial />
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
              <TechMaterial color={s.color} rim={0.55} scan={0.3} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
