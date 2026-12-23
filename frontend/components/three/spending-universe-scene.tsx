'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  MathUtils,
  ShaderMaterial,
  Vector3,
  type Group,
} from 'three';
import type { Planet, Universe } from '@/utils/spending-universe';
import { halo } from './glow';
import { palette, sliceColor } from './palette';
import { SceneLabel } from './scene-label';
import { SceneCanvas, useReducedMotion } from './stage';

/*
 * Universo de gastos: a estrela do centro é tudo o que saiu no mês e cada
 * categoria é um planeta na cor dela. O tamanho é o valor. Quem passou do
 * orçamento ganha um anel coral. Escolher um planeta leva a câmera até ele.
 *
 * Sempre no escuro, nos dois temas, como o voo pelo ano.
 */

const SPACE = '#040a09';
const OVER = '#ff8f78';
const STAR_RADIUS = 1.35;

const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/* ───────────────────────── Shaders ───────────────────────── */

const noiseGlsl = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;

const vertex = /* glsl */ `
  varying vec3 vLocal, vWorld, vNormalW;
  void main() {
    vLocal = normalize(position);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const planetFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uSeed, uTime, uGas, uFocus;
  varying vec3 vLocal, vWorld, vNormalW;
  ${noiseGlsl}
  void main() {
    vec3 p = vLocal * 2.2 + uSeed;
    float n = fbm(p);
    // gasoso: faixas torcidas. rochoso: continentes.
    float bands = 0.5 + 0.5 * sin((vLocal.y * 7.0 + (n - 0.5) * 3.2) * 2.2 + uSeed);
    float land = smoothstep(0.42, 0.56, fbm(p * 1.6 + 3.0));
    float tone = mix(land, bands, uGas);
    vec3 deep = uColor * 0.32;
    vec3 high = mix(uColor, vec3(1.0), 0.18);
    vec3 surface = mix(deep, high, tone * 0.75 + n * 0.3);

    vec3 toStar = normalize(-vWorld);
    float day = smoothstep(-0.22, 0.65, dot(vNormalW, toStar));
    vec3 c = surface * (0.05 + day * 1.15);

    // lado da noite: uma malha de luz, como cidades ligadas
    float lat = asin(clamp(vLocal.y, -1.0, 1.0)) * 9.0;
    float lon = atan(vLocal.z, vLocal.x) * 9.0;
    vec2 g = vec2(lon, lat);
    vec2 w = max(fwidth(g), vec2(1e-4));
    vec2 l = 1.0 - smoothstep(vec2(0.0), w * 1.5, abs(fract(g - 0.5) - 0.5));
    float mesh = max(l.x * step(w.x, 0.6), l.y) * (1.0 - smoothstep(0.75, 0.95, abs(vLocal.y)));
    c += uColor * mesh * (1.0 - day) * (0.3 + 0.15 * uFocus);
    // bairros acesos: pontos miúdos, agrupados onde o ruído largo permite
    float district = smoothstep(0.45, 0.7, vnoise(vLocal * 5.0 + uSeed));
    c += mix(uColor, vec3(1.0), 0.45) * smoothstep(0.74, 0.82, vnoise(vLocal * 62.0 + uSeed)) * district * (1.0 - day) * 1.1;

    vec3 view = normalize(cameraPosition - vWorld);
    float rim = pow(1.0 - max(dot(vNormalW, view), 0.0), 2.6);
    c += mix(uColor, vec3(1.0), 0.35) * rim * (0.4 + day * 0.45 + uFocus * 0.2);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

const starFragment = /* glsl */ `
  uniform float uTime;
  varying vec3 vLocal, vWorld, vNormalW;
  ${noiseGlsl}
  void main() {
    float n = fbm(vLocal * 3.0 + vec3(0.0, uTime * 0.12, uTime * 0.07));
    float cells = fbm(vLocal * 7.0 - vec3(uTime * 0.16, 0.0, 0.0) + n * 2.0);
    float heat = smoothstep(0.25, 0.8, n * 0.6 + cells * 0.6);
    vec3 c = mix(vec3(0.03, 0.42, 0.27), vec3(0.32, 1.0, 0.72), heat);
    c = mix(c, vec3(1.0, 0.98, 0.86), smoothstep(0.62, 0.95, heat) * 0.85);
    float rim = pow(1.0 - max(dot(vNormalW, normalize(cameraPosition - vWorld)), 0.0), 1.8);
    c += vec3(0.24, 0.9, 0.62) * rim * 0.9;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

const ringFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uInner, uOuter;
  varying vec3 vPos;
  void main() {
    float r = (length(vPos.xy) - uInner) / (uOuter - uInner);
    float bands = 0.45 + 0.55 * step(0.35, fract(r * 5.0 + 0.2)) * (0.6 + 0.4 * sin(r * 40.0));
    float a = smoothstep(0.0, 0.06, r) * (1.0 - smoothstep(0.9, 1.0, r)) * bands;
    gl_FragColor = vec4(uColor * 1.15, a * 0.8);
    #include <colorspace_fragment>
  }
`;

/* ───────────────────────── Mapa ───────────────────────── */

export interface Body {
  planet: Planet;
  color: string;
  radius: number;
  orbit: number;
  start: number;
  speed: number;
  tilt: number;
}

function layout(planets: Planet[]): Body[] {
  let edge = STAR_RADIUS + 1.1;
  return planets.map((planet, i) => {
    const radius = 0.3 + planet.size * 0.95;
    const orbit = edge + radius;
    edge = orbit + radius + 0.5;
    // cor escura de categoria some no espaço: sobe até ficar visível
    const color = new Color(sliceColor(planet.color, i));
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    color.setHSL(hsl.h, Math.min(0.85, hsl.s), MathUtils.clamp(hsl.l, 0.5, 0.68));
    return {
      planet,
      color: `#${color.getHexString()}`,
      radius,
      orbit,
      // ângulo áureo: vizinhos nunca começam empilhados
      start: i * 2.39996 + 0.9,
      speed: 0.16 / Math.sqrt(orbit / 3),
      tilt: (noise(i + 4) - 0.5) * 0.5,
    };
  });
}

const placeOf = (b: Body, time: number, out: Vector3) => {
  const a = b.start + time * b.speed;
  return out.set(Math.cos(a) * b.orbit, Math.sin(a * 1.0 + b.start) * 0.22 * (b.orbit / 6), Math.sin(a) * b.orbit);
};

type Clock = { orbit: number; time: number };

/* ───────────────────────── Corpos ───────────────────────── */

function Star({ clock }: { clock: RefObject<Clock> }) {
  const material = useMemo(() => new ShaderMaterial({ vertexShader: vertex, fragmentShader: starFragment, uniforms: { uTime: { value: 0 } } }), []);
  useEffect(() => () => material.dispose(), [material]);
  const glow = useRef<Group>(null);
  useFrame(({ camera }) => {
    material.uniforms.uTime.value = clock.current.time;
    // o brilho fica atrás da estrela: no centro dela, ele cortaria o planeta vizinho ao meio
    glow.current?.position.copy(camera.position).normalize().multiplyScalar(-4.5);
  });
  return (
    <group>
      <mesh material={material}>
        <sphereGeometry args={[STAR_RADIUS, 64, 48]} />
      </mesh>
      <group ref={glow}>
        <sprite scale={[13, 13, 1]}>
          <spriteMaterial map={halo()} color={palette.emeraldLight} transparent opacity={0.75} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
        <sprite scale={[29, 29, 1]}>
          <spriteMaterial map={halo()} color={palette.emeraldMid} transparent opacity={0.35} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      </group>
    </group>
  );
}

function PlanetBody({
  body,
  index,
  clock,
  selected,
  onSelect,
}: {
  body: Body;
  index: number;
  clock: RefObject<Clock>;
  selected: number | null;
  onSelect: (i: number) => void;
}) {
  const place = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const [hover, setHover] = useState(false);
  const { planet, color, radius } = body;
  const over = planet.budget !== null && planet.total > planet.budget;
  const mine = selected === index;

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: planetFragment,
        uniforms: {
          uColor: { value: new Color(color) },
          uSeed: { value: noise(index + 0.5) * 40 },
          uGas: { value: index % 3 === 1 ? 0 : 1 },
          uFocus: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [color, index],
  );
  const ring = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: ringFragment,
        uniforms: { uColor: { value: new Color(OVER) }, uInner: { value: radius * 1.4 }, uOuter: { value: radius * 2.05 } },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    [radius],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => ring.dispose(), [ring]);

  useFrame((_, dt) => {
    if (place.current) placeOf(body, clock.current.orbit, place.current.position);
    if (spin.current) spin.current.rotation.y = clock.current.time * 0.22 + index;
    const u = material.uniforms.uFocus;
    u.value = MathUtils.damp(u.value, mine || hover ? 1 : 0, 8, Math.min(dt, 0.05));
  });

  return (
    <group ref={place}>
      <group rotation={[body.tilt, 0, body.tilt * 0.7]}>
        <group ref={spin}>
          <mesh material={material}>
            <sphereGeometry args={[radius, 48, 36]} />
          </mesh>
        </group>
        {over && (
          <mesh material={ring} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
            <ringGeometry args={[radius * 1.4, radius * 2.05, 96]} />
          </mesh>
        )}
      </group>
      <sprite scale={[radius * 5, radius * 5, 1]}>
        <spriteMaterial map={halo()} color={color} transparent opacity={mine || hover ? 0.42 : 0.2} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      {/* área de clique maior que o planeta: os pequenos são difíceis de acertar */}
      <mesh
        visible={false}
        onClick={(e) => {
          if (e.delta > 6) return; // terminou de arrastar, não foi um clique
          e.stopPropagation();
          onSelect(index);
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
        <sphereGeometry args={[Math.max(radius * 1.25, 0.6), 12, 10]} />
      </mesh>
      {(selected === null || hover) && !mine && (
        <SceneLabel position={[0, -radius - 0.42, 0]} zIndex={hover ? 3 : 2}>
          <span className="whitespace-nowrap rounded-full bg-[#040a09]/70 px-2 py-0.5 text-xs font-semibold text-white">
            {planet.name}
          </span>
        </SceneLabel>
      )}
    </group>
  );
}

function Orbits({ bodies, selected }: { bodies: Body[]; selected: number | null }) {
  const lines = useMemo(
    () =>
      bodies.map((b) => {
        const n = 180;
        const a = new Float32Array((n + 1) * 3);
        const p = new Vector3();
        for (let i = 0; i <= n; i++) {
          placeOf({ ...b, speed: 1 }, (i / n) * Math.PI * 2, p);
          p.toArray(a, i * 3);
        }
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(a, 3));
        return g;
      }),
    [bodies],
  );
  useEffect(() => () => lines.forEach((g) => g.dispose()), [lines]);
  return (
    <>
      {bodies.map((b, i) => (
        <lineLoop key={b.planet.key} geometry={lines[i]}>
          <lineBasicMaterial color={b.color} transparent opacity={selected === null ? 0.26 : selected === i ? 0.07 : 0.16} depthWrite={false} blending={AdditiveBlending} />
        </lineLoop>
      ))}
    </>
  );
}

/** Estrelas ao fundo e um disco de poeira em volta do centro. */
function Starfield() {
  const [far, bright, disc] = useMemo(() => {
    const make = (n: number, put: (i: number, v: Vector3) => void) => {
      const a = new Float32Array(n * 3);
      const v = new Vector3();
      for (let i = 0; i < n; i++) {
        put(i, v);
        v.toArray(a, i * 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(a, 3));
      return g;
    };
    const sky = (i: number, v: Vector3) => {
      const y = noise(i + 0.13) * 2 - 1;
      const a = noise(i + 0.71) * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      v.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(90 + noise(i + 0.4) * 60);
    };
    return [
      make(2600, sky),
      make(170, (i, v) => sky(i + 5000, v)),
      make(1400, (i, v) => {
        const a = noise(i + 0.29) * Math.PI * 2;
        const r = 3 + Math.sqrt(noise(i + 0.83)) * 24;
        v.set(Math.cos(a) * r, (noise(i + 0.57) - 0.5) * (0.5 + r * 0.05), Math.sin(a) * r);
      }),
    ];
  }, []);
  useEffect(
    () => () => {
      far.dispose();
      bright.dispose();
      disc.dispose();
    },
    [far, bright, disc],
  );
  return (
    <>
      <points geometry={far} frustumCulled={false}>
        <pointsMaterial color="#dff7ea" size={1.7} sizeAttenuation={false} transparent opacity={0.7} depthWrite={false} />
      </points>
      <points geometry={bright} frustumCulled={false}>
        <pointsMaterial map={halo()} color="#f2fff9" size={4.2} transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      <points geometry={disc} frustumCulled={false}>
        <pointsMaterial map={halo()} color={palette.emeraldLight} size={0.13} transparent opacity={0.5} depthWrite={false} blending={AdditiveBlending} />
      </points>
      {/* nebulosas: manchas largas de cor, bem ao fundo */}
      {([[-60, 22, -70, 130, palette.emerald, 0.55], [70, -12, -60, 110, '#23506b', 0.45], [20, 40, 80, 120, palette.emerald, 0.4]] as const).map(([x, y, z, s, c, o]) => (
        <sprite key={x} position={[x, y, z]} scale={[s, s * 0.7, 1]}>
          <spriteMaterial map={halo()} color={c} transparent opacity={o} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      ))}
    </>
  );
}

/* ───────────────────────── Câmera ───────────────────────── */

export type View = { yaw: number; pitch: number; zoom: number };

function Navigator({ bodies, selected, clock, view, still }: { bodies: Body[]; selected: number | null; clock: RefObject<Clock>; view: RefObject<View>; still: boolean }) {
  const { size, invalidate } = useThree();
  const v = useMemo(() => ({ at: new Vector3(), pos: new Vector3(), look: new Vector3(), side: new Vector3(), up: new Vector3(0, 1, 0), now: new Vector3(0, 40, 60), nowLook: new Vector3() }), []);
  const orbitSpeed = useRef(1);
  const smooth = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const first = useRef(true);
  const reach = bodies.length ? bodies[bodies.length - 1].orbit + bodies[bodies.length - 1].radius : 6;

  useEffect(() => invalidate(), [selected, still, size, invalidate]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    // visitando um planeta, o resto quase para: dá para olhar com calma
    orbitSpeed.current = MathUtils.damp(orbitSpeed.current, selected === null ? 1 : 0.12, 3, dt);
    if (!still) {
      clock.current.time += dt;
      clock.current.orbit += dt * orbitSpeed.current;
    }
    const s = smooth.current;
    const ease = still ? 1e3 : 7;
    s.yaw = MathUtils.damp(s.yaw, view.current.yaw, ease, dt);
    s.pitch = MathUtils.damp(s.pitch, view.current.pitch, ease, dt);
    s.zoom = MathUtils.damp(s.zoom, view.current.zoom, ease, dt);

    const aspect = size.width / size.height;
    const tall = aspect < 0.8;
    const body = selected === null ? null : bodies[selected];
    if (body) {
      placeOf(body, clock.current.orbit, v.at);
      // fica entre a estrela e o planeta, de lado: metade dia, metade noite
      const base = Math.atan2(v.at.z, v.at.x) + Math.PI * 0.62 + s.yaw;
      const dist = (body.radius * 4.6 + 0.9) * s.zoom * (tall ? 1.5 : 1);
      const pitch = MathUtils.clamp(0.2 + s.pitch, -1.2, 1.2);
      v.pos.set(Math.cos(base) * Math.cos(pitch), Math.sin(pitch), Math.sin(base) * Math.cos(pitch)).multiplyScalar(dist).add(v.at);
      // abre espaço para o cartão: planeta à direita no computador, em cima no celular
      v.side.subVectors(v.at, v.pos).normalize().cross(v.up).normalize();
      v.look.copy(v.at).addScaledVector(v.side, tall ? 0 : -dist * 0.2);
      if (tall) v.look.y -= dist * 0.1;
    } else {
      const pitch = MathUtils.clamp((tall ? 0.95 : 0.5) + s.pitch, 0.06, 1.45);
      const yaw = 1.1 + s.yaw;
      const dist = (reach * (tall ? 1.5 / Math.max(aspect, 0.42) : 1.5 * Math.max(1, 1.5 / aspect)) + 3) * s.zoom;
      v.pos.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)).multiplyScalar(dist);
      v.look.set(0, tall ? -reach * 0.3 : 0, 0);
    }
    const k = still || first.current ? 1 : 1 - Math.exp(-dt * 2.6);
    if (first.current && !still) v.now.copy(v.pos).multiplyScalar(2.6); // chega de longe
    else v.now.lerp(v.pos, k);
    v.nowLook.lerp(v.look, k);
    first.current = false;
    camera.position.copy(v.now);
    camera.lookAt(v.nowLook);
  });
  return null;
}

export default function SpendingUniverseScene({
  universe,
  selected,
  onSelect,
  view,
  className,
}: {
  universe: Universe;
  selected: number | null;
  onSelect: (i: number) => void;
  view: RefObject<View>;
  className?: string;
}) {
  const still = useReducedMotion();
  const bodies = useMemo(() => layout(universe.planets), [universe]);
  const clock = useRef<Clock>({ orbit: 0, time: 3 });
  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  return (
    <SceneCanvas alwaysOn className={className} shadows={false} dpr={[1, 1.75]} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ position: [0, 40, 60], fov: 42, near: 0.1, far: 400 }}>
      <color attach="background" args={[SPACE]} />
      <Navigator bodies={bodies} selected={selected} clock={clock} view={view} still={still} />
      <Starfield />
      <Star clock={clock} />
      <Orbits bodies={bodies} selected={selected} />
      {bodies.map((b, i) => (
        <PlanetBody key={b.planet.key} body={b} index={i} clock={clock} selected={selected} onSelect={onSelect} />
      ))}
    </SceneCanvas>
  );
}
