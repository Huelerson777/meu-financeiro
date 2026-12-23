'use client';

import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, type Group, type Mesh } from 'three';
import { CoinMesh } from './finance-objects';
import { halo } from './glow';
import { palette } from './palette';
import { easing, pickable, useMouse, useRedrawOn } from './rig';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase, TechMaterial, useDarkTheme } from './tech';

/*
 * Contas fixas em órbita: na ordem em que vencem, com a próxima na frente. O
 * tamanho acompanha o valor. Clicar traz a conta para a frente.
 */

export interface OrbitBill {
  id: string;
  name: string;
  /** Segunda linha do rótulo, quando está na frente. */
  note: string;
  color: string;
  /** De 0 a 1, em relação à maior. */
  size: number;
}

const R = 2.7;

function Planet({ bill, angle, front, named, still, onPick }: { bill: OrbitBill; angle: number; front: boolean; named: boolean; still: boolean; onPick: () => void }) {
  const dark = useDarkTheme();
  const [hover, setHover] = useState(false);
  const mesh = useRef<Mesh>(null);
  const group = useRef<Group>(null);
  const radius = 0.2 + Math.sqrt(bill.size) * 0.26;
  useRedrawOn(hover, front, dark);
  useFrame(({ clock }, dt) => {
    const k = easing(dt, 7, still);
    if (group.current) {
      const s = front ? 1.35 : hover ? 1.15 : 1;
      group.current.scale.setScalar(group.current.scale.x + (s - group.current.scale.x) * k);
      group.current.position.y = still ? 0 : Math.sin(clock.elapsedTime * 1.2 + angle * 3) * 0.06;
    }
    if (mesh.current && !still) mesh.current.rotation.y += dt * 0.5;
  });
  return (
    <group position={[Math.sin(angle) * R, 0.35, Math.cos(angle) * R]}>
      <group ref={group}>
        <mesh ref={mesh} {...pickable(onPick, setHover)}>
          <sphereGeometry args={[radius, 40, 40]} />
          <TechMaterial color={bill.color} rim={front || hover ? 1.1 : 0.6} lines={9} scan={0} metalness={0.25} />
        </mesh>
        {front && (
          <>
            <mesh rotation={[Math.PI / 2 - 0.35, 0.2, 0]} raycast={() => null}>
              <torusGeometry args={[radius * 1.55, 0.014, 8, 72]} />
              <meshBasicMaterial color={dark ? palette.mint : palette.emerald} />
            </mesh>
            <sprite scale={[radius * 7, radius * 7, 1]} raycast={() => null}>
              <spriteMaterial map={halo()} color={bill.color} transparent opacity={dark ? 0.55 : 0.4} depthWrite={false} blending={dark ? AdditiveBlending : undefined} />
            </sprite>
          </>
        )}
        {(front || hover || named) && (
          <SceneLabel position={[0, front ? -radius - 0.36 : radius + 0.26, 0]} zIndex={front || hover ? 12 : 10}>
            <span className={`block rounded-2xl px-2.5 py-0.5 text-center leading-tight ${front ? 'max-w-[16rem] bg-card/95 shadow-lift' : 'max-w-[9rem] bg-card/75'}`}>
              <span className={`block truncate text-xs font-semibold ${front ? 'text-foreground' : 'text-muted-foreground'}`}>{bill.name}</span>
              {(front || hover) && <span className="block truncate text-xs text-muted-foreground">{bill.note}</span>}
            </span>
          </SceneLabel>
        )}
      </group>
    </group>
  );
}

function System({ bills, selected, narrow, still, onSelect }: { bills: OrbitBill[]; selected: number; narrow: boolean; still: boolean; onSelect: (i: number) => void }) {
  const dark = useDarkTheme();
  const mouse = useMouse();
  const spin = useRef<Group>(null);
  const sun = useRef<Group>(null);
  const step = (Math.PI * 2) / bills.length;
  useRedrawOn(selected, bills.length, dark);
  // o caminho mais curto até trazer a escolhida para a frente
  const goal = useRef(0);
  const target = useMemo(() => {
    const raw = -selected * step;
    const turns = Math.round((goal.current - raw) / (Math.PI * 2));
    return (goal.current = raw + turns * Math.PI * 2);
  }, [selected, step]);

  useFrame(({ camera, size, clock }, dt) => {
    const k = easing(dt, 3.4, still);
    if (spin.current) spin.current.rotation.y += (target + (still ? 0 : mouse.current.x * 0.16) - spin.current.rotation.y) * k;
    if (sun.current && !still) sun.current.rotation.y = clock.elapsedTime * 0.8;
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max(4.5 / (2 * tan), (R * 2 + 1.5) / (2 * tan * (size.width / size.height)));
    camera.position.set(0, dist * 0.42 - (still ? 0 : mouse.current.y * 0.4), dist * 0.92);
    camera.lookAt(0, -0.06, 0.3);
  });
  return (
    <>
      <group ref={sun} position={[0, 0.55, 0]}>
        <CoinMesh size={1.15} castShadow={false} />
      </group>
      <HoloBase position={[0, -0.12, 0]} radius={1.7} />
      {[R, R + 0.09].map((r, i) => (
        <mesh key={r} position={[0, 0.35, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[r, i ? 0.004 : 0.011, 6, 160]} />
          <meshBasicMaterial color={dark ? palette.emeraldLight : palette.emeraldMid} transparent opacity={i ? 0.3 : 0.5} />
        </mesh>
      ))}
      <group ref={spin}>
        {bills.map((b, i) => (
          <Planet key={b.id} bill={b} angle={i * step} front={i === selected} named={!narrow && Math.min((i - selected + bills.length) % bills.length, (selected - i + bills.length) % bills.length) <= 2} still={still} onPick={() => onSelect(i)} />
        ))}
      </group>
    </>
  );
}

export default function BillsOrbitScene({ className, ...props }: { bills: OrbitBill[]; selected: number; narrow: boolean; onSelect: (i: number) => void; className?: string }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [0, 4, 9], fov: 30 }}>
      <StudioLights shadows={false} />
      <System {...props} still={still} />
    </SceneCanvas>
  );
}
