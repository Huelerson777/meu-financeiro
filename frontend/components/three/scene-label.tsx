'use client';

import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Group } from 'three';

/**
 * Texto em HTML preso a um ponto da cena, centralizado nele e sem pegar cliques.
 *
 * No lugar do `Html` do drei: ele reaproveita o mesmo elemento quando o React
 * monta duas vezes (StrictMode) e desmonta no meio de uma renderização. Sair do
 * Início dava "removeChild: the node to be removed is not a child". Aqui cada
 * montagem tem o seu elemento, e a desmontagem espera a renderização acabar.
 */
export function SceneLabel({ position, zIndex = 10, children }: { position: [number, number, number]; zIndex?: number; children: ReactNode }) {
  const gl = useThree((s) => s.gl);
  const anchor = useRef<Group>(null);
  const tag = useRef<{ el: HTMLDivElement; root: Root } | null>(null);
  const v = useMemo(() => new Vector3(), []);

  useLayoutEffect(() => {
    const el = document.createElement('div');
    // escondido até o primeiro quadro dizer onde fica
    el.style.cssText = `position:absolute;top:0;left:0;pointer-events:none;visibility:hidden;z-index:${zIndex}`;
    gl.domElement.parentNode?.appendChild(el);
    const root = createRoot(el);
    tag.current = { el, root };
    return () => {
      tag.current = null;
      el.remove();
      setTimeout(() => root.unmount());
    };
  }, [gl, zIndex]);

  useLayoutEffect(() => {
    tag.current?.root.render(children);
  });

  useFrame(({ camera, size }) => {
    if (!tag.current || !anchor.current) return;
    anchor.current.updateWorldMatrix(true, false);
    // a câmera pode ter mudado neste quadro; com as animações pausadas, não há outro
    camera.updateMatrixWorld();
    v.setFromMatrixPosition(anchor.current.matrixWorld).project(camera);
    const { style } = tag.current.el;
    style.visibility = v.z < 1 ? 'visible' : 'hidden';
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  });

  return <group ref={anchor} position={position} />;
}
