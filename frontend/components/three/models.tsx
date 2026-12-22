'use client';

import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { ThreeElements } from '@react-three/fiber';
import { Box3, Mesh, MeshPhysicalMaterial, Vector3, type Material, type Object3D } from 'three';

/*
 * Modelos feitos no Blender (public/models/*.glb), já otimizados
 * (vértices soldados, malha simplificada e quantizada — o three lê isso sem
 * decodificador externo, então a CSP do site não precisa mudar).
 *
 * <Model name="piggy" size={2} /> carrega, centraliza e ajusta o tamanho
 * (maior dimensão = size), com sombra ligada.
 */

export type ModelName = 'coin' | 'piggy' | 'wallet' | 'safe' | 'goldbars' | 'jar' | 'calendar' | 'bank' | 'gear' | 'arrow';

const url = (name: ModelName) => `/models/${name}.glb`;

/**
 * O vidro do Blender refrata o que está atrás dele, mas as cenas têm fundo
 * transparente: não há o que refratar, e ele saía como um bloco branco.
 * Aqui vira um vidro translúcido comum, que também é mais leve de desenhar.
 */
function clearGlass(material: Material) {
  if (!(material instanceof MeshPhysicalMaterial) || material.transmission === 0) return material;
  const glass = material.clone();
  glass.transmission = 0;
  glass.transparent = true;
  glass.opacity = 0.18;
  glass.depthWrite = false;
  return glass;
}

export function Model({ name, size = 2, ...props }: ThreeElements['group'] & { name: ModelName; size?: number }) {
  // sem Draco/Meshopt: nada de decodificador baixado de CDN ou WebAssembly
  const { scene } = useGLTF(url(name), false, false);
  const object = useMemo(() => {
    const clone: Object3D = scene.clone(true);
    clone.traverse((o) => {
      if ((o as Mesh).isMesh) {
        const mesh = o as Mesh;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clearGlass) : clearGlass(mesh.material);
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const box = new Box3().setFromObject(clone);
    const dims = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const k = size / Math.max(dims.x, dims.y, dims.z, 0.0001);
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
