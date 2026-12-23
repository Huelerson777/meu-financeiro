'use client';

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, PresentationControls } from '@react-three/drei';
import type { Group } from 'three';
import { Coin, CreditCard3D, PiggyBank } from './finance-objects';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase } from './tech';

/*
 * Cena do painel verde das telas de entrar/criar conta: o cofrinho com moedas
 * orbitando. Clicar no cofrinho liga/desliga a chuva de moedas; clicar no
 * cartão vira o cartão. Arrastar gira a cena.
 */

function Orbit({ still }: { still: boolean }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (ref.current && !still) ref.current.rotation.y += dt * 0.35;
  });
  return (
    <group ref={ref}>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2;
        return <Coin key={i} still={still} spin={1 + i * 0.2} position={[Math.cos(a) * 1.9, 0.35 + (i % 2) * 0.5, Math.sin(a) * 1.9]} scale={0.32} />;
      })}
    </group>
  );
}

function Objects() {
  const still = useReducedMotion();
  const [coins, setCoins] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const pointer = (on: boolean) => () => (document.body.style.cursor = on ? 'pointer' : '');
  const float = still ? { speed: 0, floatIntensity: 0, rotationIntensity: 0 } : { speed: 1.3, floatIntensity: 0.6, rotationIntensity: 0.3 };

  return (
    <PresentationControls global={false} cursor={false} snap polar={[-0.2, 0.2]} azimuth={[-0.7, 0.7]}>
      <Float {...float}>
        <PiggyBank
          still={still}
          active={coins}
          rotation={[0, -0.7, 0]}
          scale={1.1}
          onClick={(e) => {
            e.stopPropagation();
            setCoins((v) => !v);
          }}
          onPointerOver={pointer(true)}
          onPointerOut={pointer(false)}
        />
      </Float>
      <Float {...float}>
        <CreditCard3D
          still={still}
          active={flipped}
          position={[1.55, -1.05, 0.8]}
          rotation={[-0.2, -0.5, 0.18]}
          scale={0.62}
          onClick={(e) => {
            e.stopPropagation();
            setFlipped((v) => !v);
          }}
          onPointerOver={pointer(true)}
          onPointerOut={pointer(false)}
        />
      </Float>
      <HoloBase onDark position={[0, -1.15, 0]} radius={2.5} />
      <Orbit still={still} />
    </PresentationControls>
  );
}

export default function AuthScene({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0.8, 6.5], fov: 38 }}>
      <StudioLights shadows={false} />
      <Objects />
    </SceneCanvas>
  );
}
