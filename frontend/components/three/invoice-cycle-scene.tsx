'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, InstancedMesh, MeshBasicMaterial, Object3D, type Group } from 'three';
import { halo } from './glow';
import { palette } from './palette';
import { easing, useMouse, useRedrawOn } from './rig';
import { SceneLabel } from './scene-label';
import { SceneCanvas, useReducedMotion } from './stage';
import { HoloBase, useDarkTheme } from './tech';

/*
 * O ciclo da fatura num anel: um traço por dia do mês, os que ainda entram
 * nesta fatura acesos, e marcos no fechamento, no vencimento e em hoje.
 */

const R = 1.75;
/** Dia 1 no fundo, girando no sentido do relógio. */
const spot = (day: number, days: number, r = R): [number, number, number] => {
  const a = ((day - 1) / days) * Math.PI * 2;
  return [Math.sin(a) * r, 0, -Math.cos(a) * r];
};

function Beacon({ day, days, color, height, label }: { day: number; days: number; color: string; height: number; label: string }) {
  const [x, , z] = spot(day, days);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.018, 0.018, height, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <octahedronGeometry args={[0.1]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <SceneLabel position={[0, height + 0.36, 0]}>
        <span className="block whitespace-nowrap rounded-full bg-card/90 px-2 py-0.5 text-xs font-semibold text-foreground shadow-soft">{label}</span>
      </SceneLabel>
    </group>
  );
}

function Ring({ days, today, closingDay, dueDay, turnsIn, color, still }: CycleProps & { still: boolean }) {
  const dark = useDarkTheme();
  const ticks = useRef<InstancedMesh>(null);
  const group = useRef<Group>(null);
  const sun = useRef<Group>(null);
  const mouse = useMouse();
  const material = useMemo(() => new MeshBasicMaterial(), []);
  useRedrawOn(days, today, closingDay, dueDay, color, dark);

  useLayoutEffect(() => {
    const mesh = ticks.current;
    if (!mesh) return;
    const o = new Object3D();
    const on = new Color(color);
    const off = new Color(dark ? '#2f4a40' : '#c3d3ca');
    for (let d = 1; d <= days; d++) {
      // de hoje até a véspera do fechamento, dando a volta no mês
      const open = (d - today + days) % days < turnsIn;
      const [x, , z] = spot(d, days);
      o.position.set(x, 0, z);
      o.rotation.set(0, -((d - 1) / days) * Math.PI * 2, 0);
      o.scale.set(1, open ? 2.4 : 1, 1);
      o.updateMatrix();
      mesh.setMatrixAt(d - 1, o.matrix);
      mesh.setColorAt(d - 1, open ? on : off);
    }
    mesh.count = days;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [days, today, turnsIn, color, dark]);

  useFrame(({ clock, camera, size }, dt) => {
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max(3.75 / (2 * tan), (R * 2 + 1.7) / (2 * tan * (size.width / size.height)));
    camera.position.set(0, dist * 0.62, dist * 0.79);
    camera.lookAt(0, 0.12, 0);
    const k = easing(dt, 4, still);
    if (group.current) {
      group.current.rotation.y += ((still ? 0 : mouse.current.x * 0.22) - group.current.rotation.y) * k;
      group.current.rotation.x += ((still ? 0 : mouse.current.y * 0.08) - group.current.rotation.x) * k;
    }
    if (sun.current) sun.current.scale.setScalar(still ? 1 : 1 + Math.sin(clock.elapsedTime * 2.4) * 0.12);
  });

  const close = Math.min(closingDay, days);
  const due = Math.min(dueDay, days);
  // marcos no mesmo dia ou vizinhos: um sobe, para os nomes não se cobrirem
  const near = (a: number, b: number) => Math.min((a - b + days) % days, (b - a + days) % days) < 4;
  const dueHeight = near(due, close) ? 1.05 : 0.5;
  const todayHeight = near(today, close) || near(today, due) ? (near(due, close) ? 1.6 : 1.05) : 0.42;
  const [x, , z] = spot(today, days);
  return (
    <group ref={group}>
      <instancedMesh ref={ticks} args={[undefined, material, 31]} frustumCulled={false}>
        <boxGeometry args={[0.1, 0.09, 0.32]} />
      </instancedMesh>
      <HoloBase position={[0, -0.12, 0]} radius={1.45} />
      <Beacon day={close} days={days} color={dark ? palette.mint : palette.emerald} height={0.5} label={`Fecha dia ${close}`} />
      <Beacon day={due} days={days} color={palette.gold} height={dueHeight} label={`Vence dia ${due}`} />
      <group position={[x, 0.26, z]}>
        <group ref={sun}>
          <mesh>
            <sphereGeometry args={[0.13, 24, 24]} />
            <meshBasicMaterial color={dark ? '#ffffff' : color} />
          </mesh>
          <sprite scale={[1.3, 1.3, 1]}>
            <spriteMaterial map={halo()} color={color} transparent opacity={0.9} depthWrite={false} blending={dark ? AdditiveBlending : undefined} />
          </sprite>
        </group>
        <SceneLabel position={[0, todayHeight, 0]} zIndex={12}>
          <span className="block rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">Hoje</span>
        </SceneLabel>
      </group>
    </group>
  );
}

export interface CycleProps {
  /** Dias do mês atual. */
  days: number;
  today: number;
  closingDay: number;
  dueDay: number;
  /** Quantos dias, contando hoje, ainda entram nesta fatura. */
  turnsIn: number;
  color: string;
}

export default function InvoiceCycleScene({ className, ...props }: CycleProps & { className?: string }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [0, 5, 6], fov: 30 }}>
      <Ring {...props} still={still} />
    </SceneCanvas>
  );
}
