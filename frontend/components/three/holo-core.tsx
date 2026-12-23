'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { palette } from './palette';
import { SceneCanvas, useReducedMotion } from './stage';

/*
 * Halo holográfico em volta do mostrador do mês: anéis em órbita com um
 * ponto de luz em cada um, e uma casca esparsa de partículas. Só decoração:
 * fica atrás do mostrador e não recebe cliques.
 */

const RINGS = [
  { radius: 2.05, tilt: [1.2, 0, 0.5], color: palette.emeraldLight, speed: 0.55 },
  { radius: 2.3, tilt: [-0.55, 0.4, -0.35], color: '#63d6ff', speed: -0.4 },
  { radius: 1.85, tilt: [0.3, 0.6, 0.9], color: palette.gold, speed: 0.75 },
] as const;

function Orbit({ radius, tilt, color, speed, still }: (typeof RINGS)[number] & { still: boolean }) {
  const head = useRef<Group>(null);
  useFrame((_, dt) => {
    if (head.current && !still) head.current.rotation.z += dt * speed;
  });
  return (
    <group rotation={[...tilt]}>
      <mesh>
        <torusGeometry args={[radius, 0.008, 8, 120]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} />
      </mesh>
      <group ref={head}>
        {/* cabeça e rastro: esferas cada vez menores atrás do ponto */}
        {Array.from({ length: 10 }, (_, i) => {
          const a = -Math.sign(speed) * i * 0.055;
          return (
            <mesh key={i} position={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}>
              <sphereGeometry args={[0.06 - i * 0.005, 10, 10]} />
              <meshBasicMaterial color={color} transparent opacity={1 - i * 0.095} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function Shell({ still }: { still: boolean }) {
  const ref = useRef<Group>(null);
  const positions = useMemo(() => {
    const n = 260;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const t = i * 2.39996; // ângulo áureo: pontos bem distribuídos na esfera
      a.set([Math.cos(t) * r * 2.15, y * 2.15, Math.sin(t) * r * 2.15], i * 3);
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    if (ref.current && !still) ref.current.rotation.y += dt * 0.18;
  });
  return (
    <group ref={ref} rotation={[0.35, 0, 0]}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial color={palette.emeraldLight} size={0.035} transparent opacity={0.55} depthWrite={false} />
      </points>
    </group>
  );
}

export default function HoloCore({ className }: { className?: string }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [0, 0, 6.6], fov: 42 }}>
      <Shell still={still} />
      {RINGS.map((r) => (
        <Orbit key={r.radius} {...r} still={still} />
      ))}
    </SceneCanvas>
  );
}
