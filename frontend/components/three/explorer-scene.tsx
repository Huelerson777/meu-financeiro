'use client';

import { useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, PresentationControls } from '@react-three/drei';
import { MathUtils, type Group } from 'three';
import { BarChart3D, CoinStack, CreditCard3D, DonutChart3D, PiggyBank } from './finance-objects';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { SceneLabel } from './scene-label';
import { HoloBase } from './tech';

/*
 * Carrossel 3D da seção "Explore": cinco objetos num círculo. Clicar num
 * objeto (ou nos botões fora da cena) gira o carrossel até ele ficar de
 * frente e dispara a animação dele. Dá pra arrastar para girar a cena.
 */

import { explorerOrder, type ExplorerId } from './explorer-ids';

const RADIUS = 2.25;
const STEP = (Math.PI * 2) / explorerOrder.length;

type SceneProps = {
  selected: ExplorerId;
  labels: Record<ExplorerId, string>;
  onSelect: (id: ExplorerId) => void;
};

function Item({
  id,
  index,
  selected,
  label,
  still,
  onSelect,
}: {
  id: ExplorerId;
  index: number;
  selected: boolean;
  label: string;
  still: boolean;
  onSelect: (id: ExplorerId) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const lift = useRef<Group>(null);
  const angle = index * STEP;

  useFrame((_, dt) => {
    if (!lift.current) return;
    const target = selected ? 1.12 : hovered ? 1.05 : 0.92;
    const s = MathUtils.damp(lift.current.scale.x, target, 8, dt);
    lift.current.scale.setScalar(s);
    lift.current.position.y = MathUtils.damp(lift.current.position.y, selected ? 0.18 : hovered ? 0.1 : 0, 8, dt);
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  };
  const out = () => {
    setHovered(false);
    document.body.style.cursor = '';
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(id);
  };

  const common = { active: selected, still };

  return (
    <group position={[Math.sin(angle) * RADIUS, 0, Math.cos(angle) * RADIUS]} rotation={[0, angle, 0]}>
      <group ref={lift} scale={selected ? 1.12 : 0.92} onPointerOver={over} onPointerOut={out} onClick={click}>
        {id === 'piggy' && <PiggyBank {...common} rotation={[0, -0.6, 0]} scale={0.85} />}
        {id === 'card' && <CreditCard3D {...common} rotation={[0.1, 0, -0.06]} scale={1.05} />}
        {id === 'coins' && <CoinStack {...common} scale={0.9} />}
        {id === 'bars' && <BarChart3D {...common} position={[0, -0.6, 0]} rotation={[0.25, -0.35, 0]} scale={0.75} />}
        {id === 'donut' && <DonutChart3D {...common} rotation={[-0.35, 0, 0]} scale={0.95} />}
        {/* área de clique generosa (invisível) em volta do objeto */}
        <mesh visible={false}>
          <sphereGeometry args={[1, 12, 8]} />
        </mesh>
        {hovered && !selected && (
          <SceneLabel position={[0, 1.25, 0]} zIndex={20}>
            <span className="whitespace-nowrap rounded-full border border-border/70 bg-card/90 px-3 py-1 text-xs font-semibold text-foreground shadow-soft backdrop-blur">
              {label}
            </span>
          </SceneLabel>
        )}
      </group>
    </group>
  );
}

function Carousel({ selected, labels, onSelect }: SceneProps) {
  const ring = useRef<Group>(null);
  const still = useReducedMotion();
  const index = explorerOrder.indexOf(selected);
  // ângulo acumulado: sempre gira pelo caminho mais curto
  const target = useRef(-index * STEP);
  const last = useRef(index);
  if (last.current !== index) {
    let delta = (index - last.current) % explorerOrder.length;
    if (delta > explorerOrder.length / 2) delta -= explorerOrder.length;
    if (delta < -explorerOrder.length / 2) delta += explorerOrder.length;
    target.current -= delta * STEP;
    last.current = index;
  }

  useFrame((_, dt) => {
    if (!ring.current) return;
    ring.current.rotation.y = still ? target.current : MathUtils.damp(ring.current.rotation.y, target.current, 4, dt);
  });

  return (
    <group ref={ring} rotation={[0, target.current, 0]}>
      {explorerOrder.map((id, i) => (
        <Item key={id} id={id} index={i} selected={id === selected} label={labels[id]} still={still} onSelect={onSelect} />
      ))}
    </group>
  );
}

export default function ExplorerScene({ className, ...props }: SceneProps & { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 1.9, 9.6], fov: 36 }} onPointerMissed={() => (document.body.style.cursor = '')}>
      <StudioLights />
      <PresentationControls global={false} cursor={false} snap polar={[-0.15, 0.25]} azimuth={[-0.6, 0.6]} speed={1.2}>
        <group position={[0, -0.1, 0]}>
          <Carousel {...props} />
          <HoloBase position={[0, -1.02, 0]} radius={3.6} opacity={0.8} />
        </group>
      </PresentationControls>
      <ContactShadows position={[0, -1.15, 0]} opacity={0.3} scale={10} blur={2.4} far={3} />
    </SceneCanvas>
  );
}
