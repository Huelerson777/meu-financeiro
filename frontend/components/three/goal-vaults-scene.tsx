'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  ShaderMaterial,
  type Group,
} from 'three';
import { coinAssets, CoinMesh } from './finance-objects';
import { halo } from './glow';
import { palette } from './palette';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase, TechMaterial, useDarkTheme } from './tech';

/*
 * Cofres das metas: cada meta é um tubo de vidro que enche de moedas conforme
 * a pessoa guarda. Tubo cheio = meta concluída. Guardou mais, as moedas novas
 * caem na hora. Uma cena só para todas as metas: o navegador limita quantas
 * cenas 3D podem existir na página.
 */

export interface Vault {
  id: string;
  name: string;
  /** De 0 a 1. */
  progress: number;
}

const RADIUS = 0.66;
const HEIGHT = 2.3;
const PER_LAYER = 5;
const LAYERS = 26;
const CAPACITY = PER_LAYER * LAYERS;
const LAYER_H = (HEIGHT - 0.14) / LAYERS;
const COIN = 0.52;

const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

// Geometria mais leve que a da moeda de destaque: são centenas.
let pileGeometry: CylinderGeometry | undefined;
const pile = () => (pileGeometry ??= new CylinderGeometry(0.5, 0.5, 0.13, 26));

/** Vidro: transparente de frente e aceso nas bordas, como um tubo de ensaio. */
const glassVertex = /* glsl */ `
  varying vec3 vN, vV;
  varying float vY;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vY = position.y;
    gl_Position = projectionMatrix * mv;
  }
`;
const glassFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHover, uDark, uTime;
  varying vec3 vN, vV;
  varying float vY;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    // reflexo vertical, como uma janela refletida no vidro
    float shine = smoothstep(0.62, 0.68, vN.x * 0.5 + 0.5 + vN.z * 0.12) * (1.0 - smoothstep(0.74, 0.8, vN.x * 0.5 + 0.5 + vN.z * 0.12));
    float scan = exp(-pow((vY - (fract(uTime / 6.0) * 4.0 - 2.0)) * 5.0, 2.0)) * 0.25;
    float a = f * (0.55 + uHover * 0.35) + shine * 0.16 + scan + 0.03;
    gl_FragColor = vec4(mix(uColor * 0.8, uColor, uDark), a);
    #include <colorspace_fragment>
  }
`;

function VaultTube({ vault, x, onSelect, still }: { vault: Vault; x: number; onSelect: (id: string) => void; still: boolean }) {
  const dark = useDarkTheme();
  const { invalidate } = useThree();
  const [hover, setHover] = useState(false);
  const full = vault.progress >= 1;
  const color = full ? palette.gold : dark ? palette.emeraldLight : palette.emeraldMid;
  const target = vault.progress <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, vault.progress) * CAPACITY));
  const coins = useRef<InstancedMesh>(null);
  const prize = useRef<Group>(null);
  const group = useRef<Group>(null);
  const shown = useRef(0);
  const drawn = useRef(-1);
  const dummy = useMemo(() => new Object3D(), []);
  const { materials } = coinAssets();

  const rest = useMemo(
    () =>
      Array.from({ length: CAPACITY }, (_, i) => {
        const layer = Math.floor(i / PER_LAYER);
        const a = ((i % PER_LAYER) / PER_LAYER) * Math.PI * 2 + layer * 0.63 + noise(i) * 0.3;
        const r = 0.33 + noise(i + 0.4) * 0.05;
        return {
          x: Math.cos(a) * r,
          y: 0.08 + layer * LAYER_H + noise(i + 0.2) * 0.02,
          z: Math.sin(a) * r,
          tx: (noise(i + 0.6) - 0.5) * 0.42,
          tz: (noise(i + 0.8) - 0.5) * 0.42,
          spin: noise(i + 0.9) * Math.PI * 2,
        };
      }),
    [],
  );

  const glass = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: glassVertex,
        fragmentShader: glassFragment,
        uniforms: { uColor: { value: new Color() }, uHover: { value: 0 }, uDark: { value: 1 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    [],
  );
  const cap = useMemo(() => new MeshBasicMaterial(), []);
  useEffect(
    () => () => {
      glass.dispose();
      cap.dispose();
    },
    [glass, cap],
  );
  useLayoutEffect(() => {
    glass.uniforms.uColor.value.set(color);
    glass.uniforms.uDark.value = dark ? 1 : 0;
    cap.color.set(color);
    drawn.current = -1;
    invalidate();
  }, [glass, cap, color, dark, target, invalidate]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    glass.uniforms.uTime.value = still ? 5.8 : clock.elapsedTime + x;
    glass.uniforms.uHover.value = MathUtils.damp(glass.uniforms.uHover.value, hover ? 1 : 0, 9, dt);
    if (group.current) group.current.position.y = MathUtils.damp(group.current.position.y, hover ? 0.1 : 0, 9, dt);
    if (prize.current && !still) {
      prize.current.rotation.y += dt * 1.4;
      prize.current.position.y = HEIGHT + 0.62 + Math.sin(clock.elapsedTime * 1.6 + x) * 0.06;
    }
    const mesh = coins.current;
    if (!mesh) return;
    // cada moeda leva um tempo caindo: "shown" passa do alvo para a última chegar ao fundo
    const goal = target === 0 ? 0 : target + FALL;
    if (still) shown.current = goal;
    else {
      const gap = goal - shown.current;
      // poucas moedas novas caem uma a uma; o tubo inteiro enche em menos de dois segundos
      shown.current += Math.sign(gap) * Math.min(Math.abs(gap), dt * Math.max(26, Math.min(95, Math.abs(gap) * 2.4)));
    }
    if (shown.current === drawn.current) return;
    drawn.current = shown.current;
    const count = Math.min(target, Math.ceil(shown.current));
    for (let i = 0; i < count; i++) {
      const p = MathUtils.clamp((shown.current - i) / FALL, 0, 1);
      const r = rest[i];
      const drop = 1 - p * p; // acelera na queda
      dummy.position.set(r.x * (0.4 + 0.6 * p), r.y + drop * (HEIGHT + 0.9 - r.y), r.z * (0.4 + 0.6 * p));
      dummy.rotation.set(r.tx + drop * 5, r.spin, r.tz + drop * 3);
      dummy.scale.setScalar(COIN);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[x, 0, 0]}>
      <group ref={group}>
        <instancedMesh ref={coins} args={[pile(), materials, CAPACITY]} count={0} frustumCulled={false} dispose={null} />
        <mesh material={glass} position={[0, HEIGHT / 2, 0]} renderOrder={2}>
          <cylinderGeometry args={[RADIUS, RADIUS, HEIGHT, 56, 1, true]} />
        </mesh>
        {[0, HEIGHT].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={cap}>
            <torusGeometry args={[RADIUS, 0.018, 10, 72]} />
          </mesh>
        ))}
        {/* marcas de 25%, 50% e 75% no vidro */}
        {[0.25, 0.5, 0.75].map((m) => (
          <mesh key={m} position={[0, HEIGHT * m, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[RADIUS + 0.004, 0.005, 6, 72]} />
            <meshBasicMaterial color={color} transparent opacity={0.45} />
          </mesh>
        ))}
        <mesh position={[0, -0.07, 0]}>
          <cylinderGeometry args={[RADIUS + 0.07, RADIUS + 0.12, 0.13, 56]} />
          <TechMaterial color={palette.graphite} metalness={0.7} roughness={0.3} rim={0.7} scan={0} />
        </mesh>
        {full && (
          <group ref={prize} position={[0, HEIGHT + 0.62, 0]}>
            <CoinMesh size={0.72} castShadow={false} />
          </group>
        )}
        {/* luz de dentro do tubo, na altura em que as moedas estão */}
        {dark && target > 0 && (
          <sprite position={[0, Math.min(1, vault.progress) * HEIGHT, -0.4]} scale={[3.4, 2.6, 1]}>
            <spriteMaterial map={halo()} color={color} transparent opacity={full ? 0.55 : 0.3} depthWrite={false} blending={AdditiveBlending} />
          </sprite>
        )}
      </group>
      <HoloBase position={[0, -0.15, 0]} radius={1.05} />
      <SceneLabel position={[0, -0.55, 0.6]}>
        <span className="block max-w-[7rem] sm:max-w-[12rem] truncate rounded-full bg-card/85 px-2.5 py-0.5 text-xs font-semibold text-foreground">
          {vault.name}
        </span>
      </SceneLabel>
      <mesh
        position={[0, HEIGHT / 2, 0]}
        visible={false}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(vault.id);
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
        <cylinderGeometry args={[RADIUS + 0.15, RADIUS + 0.15, HEIGHT + 0.4, 12]} />
        <meshBasicMaterial side={BackSide} />
      </mesh>
    </group>
  );
}

/** Quantas moedas ficam no ar ao mesmo tempo enquanto o tubo enche. */
const FALL = 14;

/** Enquadra todos os tubos, e a câmera acompanha de leve o mouse. */
function Frame({ count, gap, still }: { count: number; gap: number; still: boolean }) {
  const { size, invalidate } = useThree();
  const mouse = useRef({ x: 0, y: 0 });
  const at = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  useEffect(() => invalidate(), [size, count, invalidate]);
  useFrame(({ camera }, dt) => {
    const k = still ? 0 : 1 - Math.exp(-Math.min(dt, 0.05) * 4);
    at.current.x += (mouse.current.x - at.current.x) * k;
    at.current.y += (mouse.current.y - at.current.y) * k;
    const width = (count - 1) * gap + 2.5;
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max(4.3 / 2 / tan, width / 2 / (tan * (size.width / size.height)));
    camera.position.set(at.current.x * 1.6, 2 - at.current.y * 0.5, dist + 0.7);
    camera.lookAt(0, 1.16, 0);
  });
  return null;
}

export default function GoalVaultsScene({ vaults, wide, onSelect, className }: { vaults: Vault[]; /** Espaço largo: os tubos ficam mais separados. */ wide?: boolean; onSelect: (id: string) => void; className?: string }) {
  const still = useReducedMotion();
  const gap = wide ? 3 : 2.05;
  const start = (-(vaults.length - 1) * gap) / 2;
  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [0, 2, 9], fov: 30 }}>
      <Frame count={vaults.length} gap={gap} still={still} />
      <StudioLights shadows={false} />
      {vaults.map((v, i) => (
        <VaultTube key={v.id} vault={v} x={start + i * gap} onSelect={onSelect} still={still} />
      ))}
      <ContactShadows position={[0, -0.16, 0]} opacity={0.35} scale={[vaults.length * gap + 2, 4]} blur={2.2} far={1.6} frames={1} />
    </SceneCanvas>
  );
}
