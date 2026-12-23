'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { Color, ShaderMaterial, type Group, type Mesh } from 'three';
import { palette } from './palette';
import { easing, pickable, useMouse, useRedrawOn } from './rig';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';
import { HoloBase, TechMaterial, useDarkTheme } from './tech';

/*
 * A cidade dos investimentos: cada ativo é um prédio e a altura é o valor de
 * hoje. A cinta dourada marca o valor investido: o que passa dela é rendimento.
 */

export interface Building {
  id: string;
  name: string;
  /** Segunda linha do rótulo. */
  note: string;
  color: string;
  value: number;
  /** Quanto foi investido. null = não há rendimento para mostrar. */
  invested: number | null;
}

const LOT = 1.35;
const TALLEST = 3.3;

/** Lotes do centro para fora: o maior prédio fica no meio. */
function lots(count: number): [number, number][] {
  const side = Math.ceil(Math.sqrt(count)) + 2;
  const half = Math.floor(side / 2);
  const all: [number, number][] = [];
  for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) all.push([x, z]);
  return all.sort((a, b) => Math.hypot(a[0] * 0.55, a[1] * 1.2) - Math.hypot(b[0] * 0.55, b[1] * 1.2) || a[1] - b[1] || a[0] - b[0]).slice(0, count);
}

const vertexShader = /* glsl */ `
  uniform float uHeight;
  varying vec3 vP, vN, vV;
  void main() {
    vP = vec3(position.x, (position.y + 0.5) * uHeight, position.z);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normal;
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHeight, uTime, uSeed, uLit, uDark;
  varying vec3 vP, vN, vV;
  void main() {
    float across = abs(vN.x) > 0.5 ? vP.z : vP.x;
    float light = abs(vN.x) > 0.5 ? 0.62 : 1.0;
    vec3 wall = mix(uColor * 0.42, uColor * 0.2, uDark) * light;
    vec3 col = wall;
    if (abs(vN.y) < 0.5) {
      // janelas: algumas acesas, trocando devagar
      vec2 g = vec2(across * 9.0 + 0.5, vP.y * 7.0);
      vec2 id = floor(g);
      vec2 f = fract(g);
      float pane = step(0.2, f.x) * step(f.x, 0.8) * step(0.24, f.y) * step(f.y, 0.74);
      float n = fract(sin(dot(id + uSeed, vec2(12.98, 78.23))) * 43758.5);
      float on = step(0.42, fract(n + floor(uTime * 0.12 + n * 9.0) * 0.37));
      vec3 lamp = mix(uColor, vec3(1.0, 0.93, 0.74), 0.5 + n * 0.3);
      col = mix(wall, on > 0.5 ? lamp * (0.75 + 0.3 * uDark) : wall * 0.7, pane * 0.92);
      col += uColor * exp(-vP.y * 3.2) * 0.18;
      col += uColor * smoothstep(uHeight - 0.09, uHeight - 0.03, vP.y) * 0.9;
    } else {
      col = uColor * 0.75;
    }
    col += uColor * uLit * 0.22;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function Tower({ building, lot, order, height, line, open, still, onPick }: {
  building: Building;
  lot: [number, number];
  order: number;
  height: number;
  /** Altura do valor investido. */
  line: number | null;
  open: boolean;
  still: boolean;
  onPick: () => void;
}) {
  const dark = useDarkTheme();
  const [hover, setHover] = useState(false);
  const tower = useRef<Mesh>(null);
  const belt = useRef<Group>(null);
  const age = useRef(0);
  const lit = hover || open;
  const width = 0.72;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uColor: { value: new Color() }, uHeight: { value: 0.01 }, uTime: { value: 0 }, uSeed: { value: order * 7.3 }, uLit: { value: 0 }, uDark: { value: 0 } },
      }),
    [order],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    material.uniforms.uColor.value.set(building.color);
    material.uniforms.uDark.value = dark ? 1 : 0;
  }, [material, building.color, dark]);
  useRedrawOn(lit, dark, height, building.color);

  useFrame(({ clock }, dt) => {
    age.current += Math.min(dt, 0.05);
    const goal = still || age.current > order * 0.07 ? height : 0.01;
    const u = material.uniforms;
    u.uHeight.value += (goal - u.uHeight.value) * easing(dt, 4, still);
    u.uTime.value = still ? 3 : clock.elapsedTime;
    u.uLit.value += ((lit ? 1 : 0) - u.uLit.value) * easing(dt, 9, still);
    if (tower.current) {
      tower.current.scale.y = Math.max(0.01, u.uHeight.value);
      tower.current.position.y = 0.06 + u.uHeight.value / 2;
    }
    if (belt.current) belt.current.visible = u.uHeight.value > height * 0.97;
  });

  return (
    <group position={[lot[0] * LOT, 0, lot[1] * LOT]}>
      <mesh position={[0, 0.03, 0]} raycast={() => null}>
        <boxGeometry args={[1.06, 0.06, 1.06]} />
        <TechMaterial color={dark ? palette.graphite : '#e4eee8'} rim={lit ? 1 : 0.35} scan={0} />
      </mesh>
      <mesh ref={tower} material={material} {...pickable(onPick, setHover)}>
        <boxGeometry args={[width, 1, width]} />
      </mesh>
      {line !== null && (
        <group ref={belt}>
          {/* acima do prédio = perdeu: a cinta fica solta no ar, mostrando de onde caiu */}
          {[0, Math.PI / 2].flatMap((a) => [-1, 1].map((s) => (
            <mesh key={`${a}${s}`} position={[a ? (s * (width + 0.06)) / 2 : 0, 0.06 + line, a ? 0 : (s * (width + 0.06)) / 2]} rotation={[0, a, 0]} raycast={() => null}>
              <boxGeometry args={[width + 0.08, 0.035, 0.02]} />
              <meshBasicMaterial color={line > height ? '#ff6a50' : palette.gold} />
            </mesh>
          )))}
        </group>
      )}
      {(lit || order < 3) && (
        <SceneLabel position={[0, Math.max(height, line ?? 0) + 0.42, 0]} zIndex={lit ? 14 : 10}>
          <span className={`block max-w-[10rem] rounded-2xl px-2.5 py-1 text-center leading-tight ${lit ? 'bg-card/95 shadow-lift' : 'bg-card/80'}`}>
            <span className="block truncate text-xs font-semibold text-foreground">{building.name}</span>
            {lit && <span className="font-num block whitespace-nowrap text-xs text-muted-foreground">{building.note}</span>}
          </span>
        </SceneLabel>
      )}
    </group>
  );
}

function Frame({ span, still }: { span: number; still: boolean }) {
  const mouse = useMouse();
  const at = useRef(0);
  useRedrawOn(span);
  useFrame(({ camera, size, clock }, dt) => {
    at.current += (mouse.current.x - at.current) * (still ? 0 : easing(dt, 3, false));
    const tan = Math.tan((30 * Math.PI) / 360);
    const dist = Math.max((TALLEST + 2.5) / (2 * tan), (span * 1.15 + 1) / (2 * tan * (size.width / size.height)));
    const a = 0.42 + at.current * 0.4 + (still ? 0 : Math.sin(clock.elapsedTime * 0.13) * 0.12);
    camera.position.set(Math.sin(a) * dist * 0.9, dist * 0.36, Math.cos(a) * dist * 0.9);
    camera.lookAt(0, TALLEST * 0.43, 0);
  });
  return null;
}

export default function InvestmentCityScene({ buildings, className }: { buildings: Building[]; className?: string }) {
  const still = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  const sorted = useMemo(() => [...buildings].sort((a, b) => b.value - a.value), [buildings]);
  const top = Math.max(1, ...sorted.map((b) => Math.max(b.value, b.invested ?? 0)));
  // raiz: com a proporção direta, um ativo grande achataria todos os outros
  const tall = (v: number) => Math.max(0.18, Math.sqrt(Math.max(0, v) / top) * TALLEST);
  const spots = lots(sorted.length);
  const span = (Math.max(...spots.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z)))) * 2 + 1) * LOT;
  return (
    <SceneCanvas className={className} shadows={false} camera={{ position: [5, 4, 8], fov: 30 }}>
      <Frame span={span} still={still} />
      <StudioLights shadows={false} />
      {sorted.map((b, i) => (
        <Tower
          key={b.id}
          building={b}
          lot={spots[i]}
          order={i}
          height={tall(b.value)}
          line={b.invested === null || Math.abs(b.value - b.invested) < 0.01 ? null : tall(b.invested)}
          open={open === b.id}
          still={still}
          onPick={() => setOpen((o) => (o === b.id ? null : b.id))}
        />
      ))}
      <HoloBase position={[0, -0.02, 0]} radius={span * 0.5 + 0.35} />
      <ContactShadows position={[0, -0.03, 0]} opacity={0.3} scale={span + 3} blur={2.4} far={2} frames={1} />
    </SceneCanvas>
  );
}
