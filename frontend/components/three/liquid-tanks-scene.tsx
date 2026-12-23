'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { AdditiveBlending, BackSide, Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial, type Group } from 'three';
import { halo } from './glow';
import { palette } from './palette';
import { easing, pickable, useMouse, useRedrawOn } from './rig';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase, TechMaterial, useDarkTheme } from './tech';

/*
 * Reservatórios de vidro com líquido aceso, uma cena só para todos: em Contas o
 * nível é o saldo, e gotas correm de um para o outro nas transferências; em
 * Orçamento o nível é o gasto, e o que passa do limite transborda em coral.
 */

export interface Tank {
  id: string;
  name: string;
  /** Segunda linha do rótulo: saldo ou porcentagem. */
  note: string;
  color: string;
  /** De 0 a 1. */
  level: number;
  /** Passou do limite (ou conta negativa): coral. */
  alert?: boolean;
  /** Derrama pela borda. */
  spill?: boolean;
}

export interface TankFlow {
  from: string;
  to: string;
}

const CORAL = '#ff6a50';
const SHAPE = {
  tank: { r: 0.8, h: 1.75, gap: 2.35 },
  tube: { r: 0.5, h: 2.35, gap: 1.7 },
};
type Kind = keyof typeof SHAPE;
/** Lente longa: os das pontas ficam em pé, sem tombar para fora. */
const FOV = 14;

const vertexShader = /* glsl */ `
  varying vec3 vN, vV, vP;
  void main() {
    vP = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const liquidFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uSurface, uTime, uDark, uHover;
  varying vec3 vN, vV, vP;
  void main() {
    float a = atan(vP.z, vP.x);
    float wave = sin(a * 2.0 + uTime * 1.7) * 0.03 + sin(a * 3.0 - uTime * 1.2) * 0.018;
    float d = uSurface + wave - vP.y;
    if (d < 0.0) discard;
    vec3 col;
    float alpha;
    if (gl_FrontFacing) {
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
      col = uColor * (0.5 + 0.35 * exp(-d * 2.2) + f * 0.45 + uHover * 0.15);
      col += uColor * exp(-d * 34.0) * 0.8;
      // bolhas
      vec2 cell = vec2(a * 3.2, vP.y * 5.0 - uTime * 0.5);
      float n = fract(sin(dot(floor(cell), vec2(12.98, 78.23))) * 43758.5);
      col += vec3(1.0) * smoothstep(0.17 * n + 0.03, 0.0, length(fract(cell) - vec2(0.3 + 0.4 * n, 0.5))) * step(0.74, n) * 0.35;
      alpha = 0.84;
    } else {
      // a parede de trás, vista por cima da borda, faz o papel da superfície
      col = mix(uColor, vec3(1.0), 0.28 + 0.1 * uDark);
      alpha = 0.95;
    }
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;
const glassFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHover;
  varying vec3 vN, vV, vP;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    float s = vN.x * 0.5 + 0.5 + vN.z * 0.12;
    float shine = smoothstep(0.62, 0.68, s) * (1.0 - smoothstep(0.74, 0.8, s));
    gl_FragColor = vec4(mix(uColor, vec3(1.0), shine * 0.7), f * (0.6 + uHover * 0.35) + shine * 0.24 + 0.03);
    #include <colorspace_fragment>
  }
`;

const DROPS = 26;

function TankTube({ tank, kind, x, still, narrow, onSelect }: { tank: Tank; kind: Kind; x: number; still: boolean; narrow: boolean; onSelect: (id: string) => void }) {
  const { r, h } = SHAPE[kind];
  const dark = useDarkTheme();
  const [hover, setHover] = useState(false);
  const color = tank.alert ? CORAL : tank.color;
  const group = useRef<Group>(null);
  const drops = useRef<InstancedMesh>(null);
  const shown = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const mats = useMemo(() => {
    const u = { uColor: { value: new Color() }, uSurface: { value: -9 }, uTime: { value: 0 }, uDark: { value: 0 }, uHover: { value: 0 } };
    return {
      liquid: new ShaderMaterial({ vertexShader, fragmentShader: liquidFragment, uniforms: u, transparent: true, side: DoubleSide }),
      glass: new ShaderMaterial({ vertexShader, fragmentShader: glassFragment, uniforms: { uColor: { value: new Color() }, uHover: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide }),
      drop: new MeshBasicMaterial(),
    };
  }, []);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useEffect(() => {
    mats.liquid.uniforms.uColor.value.set(color);
    mats.liquid.uniforms.uDark.value = dark ? 1 : 0;
    mats.glass.uniforms.uColor.value.set(tank.alert ? CORAL : dark ? palette.emeraldLight : palette.emeraldMid);
    mats.drop.color.set(color);
  }, [mats, color, dark, tank.alert]);
  useRedrawOn(color, dark, tank.level, hover);

  useFrame(({ clock }, dt) => {
    const time = still ? 1.2 : clock.elapsedTime + x * 1.7;
    shown.current += (Math.min(1, Math.max(0, tank.level)) - shown.current) * easing(dt, 1.9, still);
    const { liquid, glass } = mats;
    // cilindro centrado na origem; vazio fica abaixo do fundo
    liquid.uniforms.uSurface.value = tank.level <= 0 ? -9 : -h / 2 + 0.05 + shown.current * (h - 0.12);
    liquid.uniforms.uTime.value = time;
    const k = easing(dt, 9, still);
    glass.uniforms.uHover.value += ((hover ? 1 : 0) - glass.uniforms.uHover.value) * k;
    liquid.uniforms.uHover.value = glass.uniforms.uHover.value;
    if (group.current) group.current.position.y += ((hover ? 0.1 : 0) - group.current.position.y) * k;
    const mesh = drops.current;
    if (!mesh) return;
    for (let i = 0; i < DROPS; i++) {
      const seed = (i * 0.618) % 1;
      const t = (time * (0.22 + seed * 0.12) + seed * 5) % 1;
      const a = i * 2.4;
      // escorre pelo vidro e acelera; some no chão
      dummy.position.set(Math.cos(a) * (r + 0.05), h - t * t * h, Math.sin(a) * (r + 0.05));
      const s = shown.current > 0.96 ? (0.035 + seed * 0.03) * (1 - t * 0.4) : 0;
      dummy.scale.set(s, s * (1.3 + t * 2.4), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[x, 0, 0]}>
      <group ref={group}>
        <mesh material={mats.liquid} position={[0, h / 2, 0]} renderOrder={1} raycast={() => null}>
          <cylinderGeometry args={[r - 0.05, r - 0.05, h - 0.04, 64, 1, true]} />
        </mesh>
        <mesh material={mats.glass} position={[0, h / 2, 0]} renderOrder={2} raycast={() => null}>
          <cylinderGeometry args={[r, r, h, 64, 1, true]} />
        </mesh>
        {[0, h].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
            <torusGeometry args={[r, 0.02, 10, 72]} />
            <meshBasicMaterial color={tank.alert ? CORAL : dark ? palette.emeraldLight : palette.emeraldMid} />
          </mesh>
        ))}
        <mesh position={[0, -0.07, 0]} raycast={() => null}>
          <cylinderGeometry args={[r + 0.06, r + 0.1, 0.13, 56]} />
          <TechMaterial color={palette.graphite} metalness={0.7} roughness={0.3} rim={0.7} scan={0} glow={tank.alert ? CORAL : undefined} />
        </mesh>
        {tank.spill && (
          <instancedMesh ref={drops} args={[undefined, mats.drop, DROPS]} frustumCulled={false} raycast={() => null}>
            <sphereGeometry args={[1, 10, 8]} />
          </instancedMesh>
        )}
        {(dark || tank.spill) && tank.level > 0 && (
          <sprite position={[0, tank.spill ? 0.1 : Math.min(1, tank.level) * h * 0.6, -0.6]} scale={[r * 5, r * 4, 1]} raycast={() => null}>
            <spriteMaterial map={halo()} color={color} transparent opacity={dark ? 0.42 : 0.3} depthWrite={false} blending={dark ? AdditiveBlending : undefined} />
          </sprite>
        )}
      </group>
      <HoloBase position={[0, -0.15, 0]} radius={r * 1.5} />
      <SceneLabel position={[0, -0.62, 0.5]}>
        <span className={`block rounded-2xl bg-card/85 px-2.5 py-1 text-center leading-tight ${narrow ? 'max-w-[5.4rem]' : 'max-w-[10rem]'}`}>
          <span className="block truncate text-xs font-semibold text-foreground">{tank.name}</span>
          <span className={`font-num block truncate text-xs ${tank.alert ? 'font-semibold text-danger' : 'text-muted-foreground'}`}>{tank.note}</span>
        </span>
      </SceneLabel>
      <mesh position={[0, h / 2, 0]} visible={false} {...pickable(() => onSelect(tank.id), setHover)}>
        <cylinderGeometry args={[r + 0.12, r + 0.12, h + 0.4, 12]} />
        <meshBasicMaterial side={BackSide} />
      </mesh>
    </group>
  );
}

const PER_FLOW = 16;

/** Gotas em arco, da borda de uma conta até a boca da outra. */
function Flow({ from, to, color, still }: { from: number; to: number; color: string; still: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const { h } = SHAPE.tank;
  const rise = 0.4 + Math.min(0.3, Math.abs(to - from) * 0.05);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    for (let i = 0; i < PER_FLOW; i++) {
      const t = (i / PER_FLOW + (still ? 0 : clock.elapsedTime * 0.22)) % 1;
      dummy.position.set(from + (to - from) * t, h - 0.1 + Math.sin(t * Math.PI) * rise, 0);
      dummy.scale.setScalar(0.055 * Math.sin(Math.min(1, t * 6) * (Math.PI / 2)) * (0.7 + 0.3 * Math.sin(i * 2.1)) * (t > 0.94 ? (1 - t) / 0.06 : 1));
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PER_FLOW]} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[1, 12, 10]} />
      <meshBasicMaterial color={color} />
    </instancedMesh>
  );
}

function Frame({ count, kind, still }: { count: number; kind: Kind; still: boolean }) {
  const mouse = useMouse();
  const at = useRef({ x: 0, y: 0 });
  const { h, gap, r } = SHAPE[kind];
  useRedrawOn(count);
  useFrame(({ camera, size }, dt) => {
    const k = still ? 0 : easing(dt, 4, false);
    at.current.x += (mouse.current.x - at.current.x) * k;
    at.current.y += (mouse.current.y - at.current.y) * k;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const width = (count - 1) * gap + r * 2 + 0.9;
    const dist = Math.max((h + (kind === 'tank' ? 2.5 : 2)) / (2 * tan), width / (2 * tan * (size.width / size.height)));
    camera.position.set(at.current.x * dist * 0.09, h * 0.5 + dist * (0.2 - at.current.y * 0.04), dist);
    camera.lookAt(0, h * (kind === 'tank' ? 0.52 : 0.42), 0);
  });
  return null;
}

export default function LiquidTanksScene({ tanks, kind, flows = [], narrow = false, onSelect, className }: {
  tanks: Tank[];
  kind: Kind;
  flows?: TankFlow[];
  narrow?: boolean;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const still = useReducedMotion();
  const { gap } = SHAPE[kind];
  const at = new Map(tanks.map((t, i) => [t.id, (i - (tanks.length - 1) / 2) * gap]));
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [0, 2, 9], fov: FOV }}>
      <Frame count={tanks.length} kind={kind} still={still} />
      <StudioLights shadows={false} />
      {tanks.map((t) => (
        <TankTube key={t.id} tank={t} kind={kind} x={at.get(t.id)!} still={still} narrow={narrow} onSelect={onSelect} />
      ))}
      {flows.map((f) =>
        at.has(f.from) && at.has(f.to) ? (
          <Flow key={`${f.from}-${f.to}`} from={at.get(f.from)!} to={at.get(f.to)!} color={tanks.find((t) => t.id === f.from)!.color} still={still} />
        ) : null,
      )}
      <ContactShadows position={[0, -0.16, 0]} opacity={0.3} scale={[tanks.length * gap + 2, 4]} blur={2.2} far={1.6} frames={1} />
    </SceneCanvas>
  );
}
