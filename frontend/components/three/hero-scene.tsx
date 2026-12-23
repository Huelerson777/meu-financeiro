'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Float } from '@react-three/drei';
import { MathUtils, type Group } from 'three';
import { Coin, CreditCard3D, PiggyBank } from './finance-objects';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase } from './tech';

/*
 * Cena de fundo do topo da apresentação: cartão, cofrinho e moedas flutuando
 * nas laterais do título, com um leve "parallax" seguindo o mouse. É só
 * decorativa (aria-hidden, sem eventos) e fica atrás do texto.
 */

function useWindowPointer() {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  return pointer;
}

function Objects() {
  const { viewport, size } = useThree();
  const still = useReducedMotion();
  const rig = useRef<Group>(null);
  const pointer = useWindowPointer();

  useFrame((_, dt) => {
    if (!rig.current) return;
    rig.current.rotation.y = MathUtils.damp(rig.current.rotation.y, pointer.current.x * 0.12, 3, dt);
    rig.current.rotation.x = MathUtils.damp(rig.current.rotation.x, pointer.current.y * 0.08, 3, dt);
  });

  // O título ocupa ~±400px do centro. Os objetos vivem só no espaço que sobra
  // nas laterais; se sobrar pouco (celular/tablet), ficam só duas moedinhas.
  const w = viewport.width;
  const edge = w / 2;
  const unit = size.width / viewport.width; // px por unidade da cena
  const sidePx = size.width / 2 - 410;
  const narrow = sidePx < 190;
  const side = sidePx / unit; // largura livre de cada lado, em unidades
  const s = narrow ? 0.55 : Math.min(1.5, side / 2.1);
  const mid = edge - side / 2; // centro da faixa livre

  const float = (speed = 1.4) =>
    still ? { speed: 0, rotationIntensity: 0, floatIntensity: 0 } : { speed, rotationIntensity: 0.5, floatIntensity: 0.8 };

  return (
    <group ref={rig}>
      {narrow ? (
        <>
          <Float {...float()}>
            <Coin still={still} position={[-edge + 0.35, 2.1, 0]} scale={0.5} rotation={[0.2, 0.6, 0]} />
          </Float>
          <Float {...float()}>
            <Coin still={still} spin={-0.6} position={[edge - 0.3, 1.5, -0.5]} scale={0.42} rotation={[-0.2, -0.4, 0]} />
          </Float>
        </>
      ) : (
        <>
          <Float {...float()}>
            <CreditCard3D still={still} position={[-mid, 0.7, 0]} rotation={[0.15, 0.55, -0.12]} scale={s} />
          </Float>
          <Float {...float(1.1)}>
            <Coin still={still} position={[-mid - 0.35 * s, -1.4, 0.6]} scale={0.55 * s} rotation={[0.3, 0, 0]} />
          </Float>
          <Float {...float(1.2)}>
            <PiggyBank still={still} active position={[mid, 0.35, 0]} rotation={[0, -0.75, 0]} scale={0.82 * s} />
          </Float>
          <HoloBase position={[mid, -0.75 * s, 0]} rotation={[-Math.PI / 2 + 0.2, 0, 0]} radius={1.05 * s} />
          <Float {...float(1.6)}>
            <Coin still={still} spin={-1} position={[mid + 0.45 * s, -1.6, 0.4]} scale={0.45 * s} />
          </Float>
          <Float {...float(0.9)}>
            <Coin still={still} spin={0.5} position={[-mid + 0.6 * s, 2.1, -1]} scale={0.35 * s} />
          </Float>
        </>
      )}
      {!narrow && <ContactShadows position={[0, -2.4, 0]} opacity={0.18} scale={w} blur={2.6} far={4} frames={still ? 1 : Infinity} />}
    </group>
  );
}

export default function HeroScene({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 9], fov: 35 }} style={{ pointerEvents: 'none' }}>
      <StudioLights shadows={false} />
      <Objects />
    </SceneCanvas>
  );
}
