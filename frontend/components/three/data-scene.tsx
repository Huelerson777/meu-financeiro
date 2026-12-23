'use client';

import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, PresentationControls, RoundedBox } from '@react-three/drei';
import { MathUtils, Shape, type Group, type Mesh } from 'three';
import { formatCurrency } from '@/utils/currency';
import { sliceColor } from './palette';
import { HoloBase, SlabMaterial, TechMaterial } from './tech';
import { SceneLabel } from './scene-label';
import { LookAt, SceneCanvas, StudioLights, useReducedMotion } from './stage';

/*
 * Gráficos 3D com os dados de verdade do usuário, para o widget "Seu mês em
 * 3D" do Início: rosca de categorias (fatias com altura e cor da categoria) e
 * barras de entradas × saídas mês a mês. Passar o mouse/tocar mostra o valor;
 * arrastar gira.
 */

export type Slice = { name: string; value: number; color?: string };
export type MonthBar = { month: string; receitas: number; despesas: number };

const { damp } = MathUtils;
const INCOME = '#1f8a66';
const EXPENSE = '#c9553f';

const safeColor = sliceColor;

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none whitespace-nowrap rounded-xl border border-border/70 bg-card/95 px-3 py-1.5 text-center shadow-lift backdrop-blur">
      {children}
    </div>
  );
}

function useHover() {
  const [hovered, setHovered] = useState<number | null>(null);
  const bind = (i: number) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(i);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHovered((h) => (h === i ? null : h));
      document.body.style.cursor = '';
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      setHovered((h) => (h === i ? null : i)); // toque no celular
    },
  });
  return { hovered, bind };
}

/* ───────────────────────── Rosca de categorias ───────────────────────── */

function DonutSlice({
  start,
  arc,
  color,
  height,
  active,
  still,
  ...events
}: {
  start: number;
  arc: number;
  color: string;
  height: number;
  active: boolean;
  still: boolean;
} & ReturnType<ReturnType<typeof useHover>['bind']>) {
  const ref = useRef<Group>(null);
  const mid = start + arc / 2;
  useFrame((_, dt) => {
    if (!ref.current) return;
    const out = active ? 0.18 : 0;
    const k = still ? 1 : dt;
    ref.current.position.x = still ? Math.cos(mid) * out : damp(ref.current.position.x, Math.cos(mid) * out, 10, k);
    ref.current.position.z = still ? -Math.sin(mid) * out : damp(ref.current.position.z, -Math.sin(mid) * out, 10, k);
    ref.current.position.y = still ? (active ? 0.1 : 0) : damp(ref.current.position.y, active ? 0.1 : 0, 10, k);
  });
  // A fatia é um setor de anel (contorno 2D) extrudado pra cima e deitado no plano XZ.
  const shape = useMemo(() => {
    const s = new Shape();
    const a0 = start + 0.012;
    const a1 = start + Math.max(arc - 0.012, 0.01);
    s.absarc(0, 0, 1.25, a0, a1, false);
    s.absarc(0, 0, 0.62, a1, a0, true);
    return s;
  }, [start, arc]);
  return (
    <group ref={ref}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow {...events}>
        <extrudeGeometry
          args={[shape, { depth: height, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 40 }]}
        />
        <TechMaterial color={color} rim={active ? 1 : 0.45} scan={0} />
      </mesh>
    </group>
  );
}

function CategoryDonut({ slices }: { slices: Slice[] }) {
  const still = useReducedMotion();
  const { hovered, bind } = useHover();
  const spin = useRef<Group>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const max = Math.max(...slices.map((s) => s.value), 1);

  const segs = useMemo(() => {
    let start = 0;
    return slices.map((s, i) => {
      const arc = (s.value / total) * Math.PI * 2;
      // altura proporcional ao valor: a maior categoria é a fatia mais alta
      const seg = { ...s, start, arc, color: safeColor(s.color, i), height: 0.25 + (s.value / max) * 0.55 };
      start += arc;
      return seg;
    });
  }, [slices, total, max]);

  useFrame((_, dt) => {
    if (spin.current && !still && hovered === null) spin.current.rotation.y += dt * 0.12;
  });

  const h = hovered !== null ? segs[hovered] : null;

  return (
    <group position={[0, -0.4, 0]}>
      <group ref={spin}>
        {segs.map((s, i) => (
          <DonutSlice key={s.name + i} {...s} active={hovered === i} still={still} {...bind(i)} />
        ))}
      </group>
      <SceneLabel position={[0, 1.55, 0]} zIndex={20}>
        <Label>
          {h ? (
            <>
              <span className="block text-xs font-semibold text-muted-foreground">{h.name}</span>
              <span className="font-num text-sm font-bold text-foreground">
                {formatCurrency(h.value)} · {((h.value / total) * 100).toFixed(0)}%
              </span>
            </>
          ) : (
            <>
              <span className="block text-xs font-semibold text-muted-foreground">Gasto no mês</span>
              <span className="font-num text-sm font-bold text-foreground">{formatCurrency(total)}</span>
            </>
          )}
        </Label>
      </SceneLabel>
    </group>
  );
}

/* ───────────────────────── Barras do ano ───────────────────────── */

function Bar3D({
  x,
  height,
  color,
  delay,
  dim,
  still,
  ...events
}: {
  x: number;
  height: number;
  color: string;
  delay: number;
  dim: boolean;
  still: boolean;
} & ReturnType<ReturnType<typeof useHover>['bind']>) {
  const ref = useRef<Mesh>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.current += dt;
    const target = still || t.current > delay ? 1 : 0.001;
    const s = still ? 1 : damp(ref.current.scale.y, target, 5, dt);
    ref.current.scale.y = Math.max(s, 0.001);
    ref.current.position.y = (Math.max(height, 0.02) * ref.current.scale.y) / 2 + 0.05;
  });
  return (
    <mesh ref={ref} position={[x, 0.05, 0]} scale={[1, still ? 1 : 0.001, 1]} castShadow {...events}>
      <boxGeometry args={[0.2, Math.max(height, 0.02), 0.34]} />
      <TechMaterial color={color} glow={color === EXPENSE ? '#ff8f78' : undefined} top={height > 0.12 ? height / 2 : undefined} lines={8} lineStrength={0.22} rim={0.4} scan={0} transparent opacity={dim ? 0.35 : 1} />
    </mesh>
  );
}

function YearBars({ months }: { months: MonthBar[] }) {
  const still = useReducedMotion();
  const { hovered, bind } = useHover();
  const max = Math.max(...months.flatMap((m) => [m.receitas, m.despesas]), 1);
  const gap = 0.56;
  const width = (months.length - 1) * gap;
  const H = 2.2;

  const h =
    hovered !== null
      ? (() => {
          const i = Math.floor(hovered / 2);
          const income = hovered % 2 === 0;
          const m = months[i];
          const value = income ? m.receitas : m.despesas;
          return { m, income, x: -width / 2 + i * gap + (income ? -0.11 : 0.11), top: (value / max) * H };
        })()
      : null;

  return (
    <group position={[0, -1.1, 0]}>
      <RoundedBox args={[width + 0.9, 0.08, 1.1]} radius={0.04} smoothness={3} receiveShadow>
        <SlabMaterial />
      </RoundedBox>
      {months.map((m, i) => {
        const x = -width / 2 + i * gap;
        return (
          <group key={m.month + i}>
            <Bar3D x={x - 0.11} height={(m.receitas / max) * H} color={INCOME} delay={i * 0.05} dim={hovered !== null && hovered !== i * 2} still={still} {...bind(i * 2)} />
            <Bar3D x={x + 0.11} height={(m.despesas / max) * H} color={EXPENSE} delay={i * 0.05 + 0.03} dim={hovered !== null && hovered !== i * 2 + 1} still={still} {...bind(i * 2 + 1)} />
            <SceneLabel position={[x, -0.02, 0.75]} zIndex={10}>
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">{m.month.slice(0, 3)}</span>
            </SceneLabel>
          </group>
        );
      })}
      {h && (
        <SceneLabel position={[h.x, Math.min(h.top + 0.45, H + 0.2), 0]} zIndex={20}>
          <Label>
            <span className="block text-xs font-semibold text-muted-foreground">
              {h.m.month} · {h.income ? 'Entradas' : 'Saídas'}
            </span>
            <span className={`font-num text-sm font-bold ${h.income ? 'text-success' : 'text-danger'}`}>
              {formatCurrency(h.income ? h.m.receitas : h.m.despesas)}
            </span>
          </Label>
        </SceneLabel>
      )}
    </group>
  );
}

export default function DataScene({
  className,
  mode,
  slices,
  months,
}: {
  className?: string;
  mode: 'categories' | 'year';
  slices: Slice[];
  months: MonthBar[];
}) {
  return (
    <SceneCanvas
      className={className}
      camera={mode === 'categories' ? { position: [0, 3.1, 4.5], fov: 40 } : { position: [0, 1.5, 5.4], fov: 40 }}
      onPointerMissed={() => (document.body.style.cursor = '')}
    >
      <LookAt target={mode === 'categories' ? [0, -0.15, 0] : [0, -0.15, 0]} />
      <StudioLights />
      <PresentationControls global={false} cursor={false} snap polar={[-0.3, 0.3]} azimuth={[-0.9, 0.9]} speed={1.3}>
        {mode === 'categories' ? <CategoryDonut slices={slices} /> : <YearBars months={months} />}
      </PresentationControls>
      {mode === 'categories' && <HoloBase position={[0, -0.45, 0]} radius={2.15} />}
      <ContactShadows position={[0, mode === 'categories' ? -0.42 : -1.12, 0]} opacity={0.3} scale={12} blur={2.4} far={3} />
    </SceneCanvas>
  );
}
