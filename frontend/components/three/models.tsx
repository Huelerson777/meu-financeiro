'use client';

import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { ThreeElements } from '@react-three/fiber';
import { Box3, Matrix4, Mesh, MeshPhysicalMaterial, Vector3, type Material, type Object3D } from 'three';
import { palette } from './palette';
import { techify } from './tech';

/*
 * Modelos feitos no Blender (public/models/*.glb), já otimizados
 * (vértices soldados, malha simplificada e quantizada — o three lê isso sem
 * decodificador externo, então a CSP do site não precisa mudar).
 *
 * <Model name="piggy" size={2} /> carrega, centraliza e ajusta o tamanho
 * (maior dimensão = size), com sombra ligada.
 */

export type ModelName = 'piggy' | 'wallet' | 'safe' | 'goldbars' | 'jar' | 'calendar' | 'bank' | 'gear' | 'arrow';

const url = (name: ModelName) => `/models/${name}.glb`;

/*
 * Acabamento por material do Blender (o nome vem do .glb): corpo em grafite e
 * titânio, detalhes acesos em esmeralda e ouro só onde é dinheiro.
 */
type Finish = {
  color: string;
  metalness: number;
  roughness: number;
  /** Peça que acende sozinha (LED, visor). */
  emissive?: number;
  /** Tem as linhas de leitura. */
  lines?: boolean;
  rim?: number;
  glow?: string;
};

const body: Finish = { color: '#17453a', metalness: 0.55, roughness: 0.26, lines: true, rim: 0.85 };
const led: Finish = { color: palette.emeraldLight, metalness: 0, roughness: 0.35, emissive: 0.75, rim: 0.3 };
const dark: Finish = { color: '#1b332b', metalness: 0.5, roughness: 0.36, lines: true, rim: 0.8 };
const titanium: Finish = { color: palette.titanium, metalness: 0.85, roughness: 0.28, rim: 0.5 };
const gold: Finish = { color: '#f0b94a', metalness: 0.8, roughness: 0.22, rim: 0.35, glow: '#ffd98a' };

const finishes: Record<string, Finish> = {
  Gold: gold,
  PiggySkin: body,
  Snout: led,
  Ink: led,
  Arrow: { ...led, emissive: 0.35, rim: 0.8 },
  Stone: titanium,
  Roof: body,
  Paper: dark,
  Head: { ...led, emissive: 0.3 },
  Ring: titanium,
  GearMetal: titanium,
  Lid: dark,
  Steel: dark,
  Door: body,
  Leather: dark,
  CardPeek: led,
  Stitch: led,
};

/**
 * O vidro do Blender refrata o que está atrás dele, mas as cenas têm fundo
 * transparente: não há o que refratar, e ele saía como um bloco branco.
 * Aqui vira um vidro translúcido comum, que também é mais leve de desenhar.
 */
function restyle(material: Material, matrix: Matrix4): Material {
  if (material instanceof MeshPhysicalMaterial && material.transmission > 0) {
    const glass = material.clone();
    glass.transmission = 0;
    glass.transparent = true;
    glass.opacity = 0.16;
    glass.depthWrite = false;
    glass.color.set(palette.emeraldMid);
    glass.envMapIntensity = 0.35;
    return techify(glass, { rim: 1.6, scan: 0.6, matrix });
  }
  const f = finishes[material.name];
  if (!f) return material;
  const m = new MeshPhysicalMaterial({
    name: material.name,
    color: f.color,
    metalness: f.metalness,
    roughness: f.roughness,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    side: material.side,
  });
  if (f.emissive) {
    m.emissive.set(f.color);
    m.emissiveIntensity = f.emissive;
  }
  return techify(m, { rim: f.rim, lines: f.lines ? 15 : 0, lineStrength: 0.4, glow: f.glow, matrix });
}

export function Model({ name, size = 2, ...props }: ThreeElements['group'] & { name: ModelName; size?: number }) {
  // sem Draco/Meshopt: nada de decodificador baixado de CDN ou WebAssembly
  const { scene } = useGLTF(url(name), false, false);
  const object = useMemo(() => {
    const clone: Object3D = scene.clone(true);
    const box = new Box3().setFromObject(clone);
    const dims = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const longest = Math.max(dims.x, dims.y, dims.z, 0.0001);
    // vértice → espaço do objeto com altura 1: linhas e faixa de luz ficam iguais em todo modelo
    const toUnit = new Matrix4().makeScale(1 / longest, 1 / longest, 1 / longest).multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z));
    clone.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      const mesh = o as Mesh;
      const matrix = toUnit.clone().multiply(mesh.matrixWorld);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => restyle(m, matrix)) : restyle(mesh.material, matrix);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    const k = size / longest;
    clone.position.sub(center.multiplyScalar(k));
    clone.scale.setScalar(k);
    return clone;
  }, [scene, size]);
  return (
    <group {...props}>
      <primitive object={object} />
    </group>
  );
}

export const preloadModel = (name: ModelName) => useGLTF.preload(url(name), false, false);
