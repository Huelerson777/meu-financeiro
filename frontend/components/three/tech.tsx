'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { Color, DoubleSide, Matrix4, MeshPhysicalMaterial, ShaderMaterial, type Material } from 'three';
import { useReducedMotion } from '@/stores/motion-store';
import { palette } from './palette';

/*
 * Acabamento "tecnológico" dos objetos 3D, tudo em shader (nenhum arquivo ou
 * efeito de pós-processamento a mais):
 *  - contorno de luz esmeralda nas bordas do objeto;
 *  - linhas finas de leitura, como as camadas de um escaneamento;
 *  - uma faixa de luz que sobe pelo objeto de tempos em tempos;
 *  - base holográfica (HoloBase) embaixo.
 */

/** Um relógio só para todas as cenas da página (cada quadro grava a mesma hora). */
const time = { value: 0 };
// Com as animações pausadas, o relógio para num ponto em que a faixa de luz está fora do objeto.
const RESTING_TIME = 4.4;

export function TechClock() {
  const still = useReducedMotion();
  useFrame(() => {
    time.value = still ? RESTING_TIME : performance.now() / 1000;
  });
  return null;
}

export type TechOptions = {
  /** Cor da luz (contorno, linhas e faixa). */
  glow?: string;
  /** Força do contorno. */
  rim?: number;
  /** Linhas de leitura por unidade de altura (0 = sem linhas). */
  lines?: number;
  lineStrength?: number;
  /** Força da faixa de luz que sobe. */
  scan?: number;
  /** Altura (local) do topo aceso, para barras e fitas. */
  top?: number;
  /** Leva a posição do vértice para um espaço em que o objeto tem altura ~1. */
  matrix?: Matrix4;
};

export function techify<T extends Material>(material: T, options: TechOptions = {}): T {
  const { glow = palette.emeraldLight, rim = 0.7, lines = 0, lineStrength = 0.35, scan = 0.6, top = 1e5, matrix } = options;
  const uniforms = {
    uTechTime: time,
    uTechGlow: { value: new Color(glow) },
    uTechRim: { value: rim },
    uTechLines: { value: lines },
    uTechLineK: { value: lineStrength },
    uTechScan: { value: scan },
    uTechTop: { value: top },
    uTechMatrix: { value: matrix ?? new Matrix4() },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uTechMatrix;\nvarying vec3 vTech;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTech = (uTechMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTechTime, uTechRim, uTechLines, uTechLineK, uTechScan, uTechTop;
        uniform vec3 uTechGlow;
        varying vec3 vTech;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
          float light = pow(1.0 - facing, 2.6) * uTechRim;

          // linhas de leitura: somem quando ficariam menores que um pixel (evita moiré)
          float c = vTech.y * uTechLines;
          float w = fwidth(c);
          float line = 1.0 - smoothstep(0.4, 1.4, abs(fract(c - 0.5) - 0.5) / max(w, 1e-4));
          light += line * smoothstep(0.001, 0.006, w) * (1.0 - smoothstep(0.05, 0.16, w)) * uTechLineK;

          // faixa que sobe em ~2,5 s e descansa outros 3 s
          float d = vTech.y - (fract(uTechTime / 5.5) * 2.6 - 0.7);
          light += (exp(-abs(d) * 34.0) + (1.0 - smoothstep(0.0, 0.28, -d)) * step(d, 0.0) * 0.22) * uTechScan;

          light += smoothstep(uTechTop - 0.07, uTechTop - 0.01, vTech.y) * 0.9;
          totalEmissiveRadiance += uTechGlow * light;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'poupay-tech';
  return material;
}

type TechMaterialProps = TechOptions & Omit<ThreeElements['meshPhysicalMaterial'], 'args' | 'ref'>;

/** meshPhysicalMaterial com o acabamento acima. Trocar cor ou opacidade não recria o material. */
export function TechMaterial({ glow, rim, lines, lineStrength, scan, top, matrix, ...props }: TechMaterialProps) {
  const material = useMemo(
    () => techify(new MeshPhysicalMaterial(), { glow, rim, lines, lineStrength, scan, top, matrix }),
    [glow, rim, lines, lineStrength, scan, top, matrix],
  );
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" roughness={0.3} metalness={0.35} clearcoat={0.8} clearcoatRoughness={0.2} {...props} />;
}

/** Acompanha o tema pela classe do <html> (os Canvas ficam fora do contexto do next-themes). */
export function useDarkTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/**
 * Placa sob os gráficos. Segue o tema: os meses são escritos por cima dela e
 * precisam de contraste. Sem contorno, que acenderia a face de cima inteira.
 */
export function SlabMaterial() {
  const dark = useDarkTheme();
  return <meshStandardMaterial color={dark ? palette.graphite : palette.paper} metalness={dark ? 0.5 : 0} roughness={dark ? 0.5 : 0.75} />;
}

const holoVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const holoFragment = /* glsl */ `
  uniform float uTechTime, uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  const float TAU = 6.2831853;

  float ring(float r, float at, float width) {
    float w = fwidth(r);
    return 1.0 - smoothstep(width, width + w * 1.5, abs(r - at));
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float turn = atan(p.y, p.x) / TAU;
    float a = exp(-r * 3.2) * 0.55;
    a += ring(r, 0.52, 0.006) * 0.6;
    a += ring(r, 0.94, 0.006) * 0.45;
    // marcações de régua girando devagar
    float ticks = step(0.55, fract((turn + uTechTime * 0.012) * 72.0));
    a += ring(r, 0.8, 0.028) * ticks * 0.5;
    // três arcos girando ao contrário
    float arcs = step(0.62, fract((turn - uTechTime * 0.045) * 3.0));
    a += ring(r, 0.66, 0.014) * arcs * 0.95;
    // varredura de radar
    float sweep = pow(fract(turn - uTechTime * 0.11), 7.0);
    a += sweep * 0.28 * (1.0 - smoothstep(0.88, 0.94, r));
    a *= 1.0 - smoothstep(0.95, 1.0, r);
    gl_FragColor = vec4(uColor, a * uOpacity);
    #include <colorspace_fragment>
  }
`;

/** Base holográfica: anéis, régua e varredura de radar num plano só. */
export function HoloBase({ radius = 1.6, opacity = 1, onDark, ...props }: ThreeElements['mesh'] & { radius?: number; opacity?: number; onDark?: boolean }) {
  const theme = useDarkTheme();
  const dark = onDark ?? theme;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: holoVertex,
        fragmentShader: holoFragment,
        uniforms: {
          uTechTime: time,
          uOpacity: { value: opacity },
          uColor: { value: new Color(dark ? palette.emeraldLight : palette.emerald) },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    [dark, opacity],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} {...props}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
