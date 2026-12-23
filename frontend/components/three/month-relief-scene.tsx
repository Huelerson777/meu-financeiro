'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, RoundedBox } from '@react-three/drei';
import { CanvasTexture, MathUtils, type Group, type Mesh } from 'three';
import { formatCurrencyRound } from '@/utils/currency';
import type { CalendarDay } from '@/utils/month-calendar';
import { palette } from './palette';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { TechMaterial, useDarkTheme } from './tech';

/*
 * O mês em relevo: a mesma grade do calendário, com cada dia mais alto quanto
 * mais saiu nele. O que ainda vence é um bloco vazado, à espera.
 */

const CELL = 1.12;
const TALLEST = 2.6;

const numbers = new Map<string, CanvasTexture>();

/** O número do dia gravado na placa: some atrás das torres, como deve ser. */
function dayNumber(day: number, ink: string) {
  const key = `${day}${ink}`;
  const known = numbers.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = `700 54px ${getComputedStyle(document.body).fontFamily}`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(day), 64, 35);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  numbers.set(key, texture);
  return texture;
}

function DayBlock({ day, x, z, order, selected, dueShare, still, onSelect }: {
  day: CalendarDay;
  x: number;
  z: number;
  order: number;
  selected: boolean;
  /** Altura do que vence, na mesma escala do que saiu. */
  dueShare: number;
  still: boolean;
  onSelect: (iso: string) => void;
}) {
  const dark = useDarkTheme();
  const { invalidate } = useThree();
  const [hover, setHover] = useState(false);
  const column = useRef<Mesh>(null);
  const root = useRef<Group>(null);
  const age = useRef(0);
  const height = Math.max(0.001, day.heat * TALLEST);
  const lit = hover || selected;
  useEffect(() => invalidate(), [lit, height, invalidate]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    age.current += dt;
    // sobe em onda, do dia 1 ao último
    const goal = still || age.current > order * 0.018 ? height : 0.001;
    const mesh = column.current;
    if (mesh) {
      const h = still ? goal : MathUtils.damp(mesh.scale.y, goal, 6, dt);
      mesh.scale.y = Math.max(0.001, h);
      mesh.position.y = 0.09 + mesh.scale.y / 2;
      mesh.visible = mesh.scale.y > 0.01;
    }
    if (root.current) root.current.position.y = still ? (lit ? 0.14 : 0) : MathUtils.damp(root.current.position.y, lit ? 0.14 : 0, 10, dt);
  });

  const base = day.isToday ? palette.emeraldLight : dark ? '#1c332a' : '#f4faf6';
  const waiting = day.overdue ? '#e2644c' : palette.gold;
  return (
    <group position={[x, 0, z]}>
      <group ref={root}>
        <RoundedBox
          args={[0.98, 0.16, 0.98]}
          radius={0.07}
          smoothness={3}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(day.iso);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHover(false);
            document.body.style.cursor = '';
          }}
        >
          <TechMaterial color={selected ? palette.emeraldMid : base} rim={lit ? 1 : 0.35} scan={0} />
        </RoundedBox>
        <mesh position={[0, 0.085, 0.33]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.6, 0.3]} />
          <meshBasicMaterial map={dayNumber(day.day, dark || selected ? '#ffffff' : '#14231d')} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={column} position={[0, 0, -0.13]} scale={[1, 0.001, 1]}>
          <boxGeometry args={[0.6, 1, 0.6]} />
          <TechMaterial color={dark ? palette.emeraldMid : palette.emerald} rim={lit ? 1 : 0.6} scan={0.4} />
        </mesh>
        {day.due > 0 && (
          <mesh position={[0, 0.09 + height + Math.max(0.25, dueShare * TALLEST) / 2, -0.13]}>
            <boxGeometry args={[0.6, Math.max(0.25, dueShare * TALLEST), 0.6]} />
            <meshStandardMaterial color={waiting} transparent opacity={lit ? 0.6 : 0.36} roughness={0.3} depthWrite={false} />
          </mesh>
        )}
      </group>
      {hover && (day.spent > 0 || day.due > 0) && (
        <SceneLabel zIndex={20} position={[0, height + (day.due > 0 ? Math.max(0.25, dueShare * TALLEST) : 0) + 0.7, 0]}>
          <span className="block whitespace-nowrap rounded-xl border border-border/70 bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-lift">
            Dia {day.day} · {formatCurrencyRound(day.spent || day.due)}
            {day.spent <= 0 && ' a pagar'}
          </span>
        </SceneLabel>
      )}
    </group>
  );
}

/** Câmera no alto, de lado, que cabe a grade inteira em qualquer tela. */
function Frame({ rows, still }: { rows: number; still: boolean }) {
  const { size, invalidate } = useThree();
  const mouse = useRef({ x: 0, y: 0 });
  const at = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') mouse.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  useEffect(() => invalidate(), [size, rows, invalidate]);
  useFrame(({ camera }, dt) => {
    const k = still ? 0 : 1 - Math.exp(-Math.min(dt, 0.05) * 3);
    at.current.x += (mouse.current.x - at.current.x) * k;
    at.current.y += (mouse.current.y - at.current.y) * k;
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max((rows * CELL * 0.95 + TALLEST + 0.4) / (2 * tan), (7 * CELL + 1.6) / (2 * tan * (size.width / size.height)));
    const angle = -0.42 + at.current.x * 0.28;
    const up = 0.86 - at.current.y * 0.12;
    camera.position.set(Math.sin(angle) * Math.cos(up) * dist, Math.sin(up) * dist, Math.cos(angle) * Math.cos(up) * dist);
    camera.lookAt(0, 0.1, 0);
  });
  return null;
}

export default function MonthReliefScene({ days, offset, selected, onSelect, className }: {
  days: CalendarDay[];
  offset: number;
  selected: string;
  onSelect: (iso: string) => void;
  className?: string;
}) {
  const still = useReducedMotion();
  const rows = Math.ceil((offset + days.length) / 7);
  const top = useMemo(() => Math.max(1, ...days.map((d) => d.spent), ...days.map((d) => d.due)), [days]);
  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [-4, 9, 11], fov: 30 }}>
      <Frame rows={rows} still={still} />
      <StudioLights shadows={false} />
      {days.map((d, i) => {
        const at = offset + i;
        return (
          <DayBlock
            key={d.iso}
            day={d}
            order={i}
            x={((at % 7) - 3) * CELL}
            z={(Math.floor(at / 7) - (rows - 1) / 2) * CELL}
            selected={d.iso === selected}
            dueShare={Math.sqrt(d.due / top)}
            still={still}
            onSelect={onSelect}
          />
        );
      })}
      <ContactShadows position={[0, -0.1, 0]} opacity={0.3} scale={[12, 10]} blur={2.4} far={2} frames={1} />
    </SceneCanvas>
  );
}
