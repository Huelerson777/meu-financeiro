'use client';

import { Component, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Canvas, useThree, type CanvasProps } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { useReducedMotion } from '@/stores/motion-store';
import { useSceneStore } from '@/stores/scene-store';
import { TechClock } from './tech';

/*
 * Peças comuns das cenas 3D: luz de estúdio (sem HDR baixado da internet),
 * pausa quando a cena sai da tela, respeito a "reduzir movimento" e um
 * fallback silencioso quando o aparelho não tem WebGL.
 */

// Regra única de movimento (preferência do app + sistema) — ver stores/motion-store.ts
export { useReducedMotion };

export function useInView(ref: RefObject<Element | null>, rootMargin = '120px') {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

/** Aponta a câmera para um ponto (o padrão do R3F é olhar reto pra frente). */
export function LookAt({ target }: { target: [number, number, number] }) {
  const camera = useThree((s) => s.camera);
  const [x, y, z] = target;
  useEffect(() => {
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
  }, [camera, x, y, z]);
  return null;
}

/** Luz de estúdio: painéis de luz virtuais refletidos nos materiais brilhantes. */
export function StudioLights({ shadows = true }: { shadows?: boolean }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[4, 6, 5]}
        intensity={1.6}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <directionalLight position={[-5, 2, -3]} intensity={0.5} color="#9fe7c8" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 4]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} color="#dff7ea" />
        <Lightformer form="ring" intensity={1.5} position={[4, 2, -2]} scale={2} color="#f6d78a" />
        {/* tubos de luz: os reflexos finos e compridos que dão cara de metal usinado */}
        <Lightformer form="rect" intensity={5} position={[3.5, 0.5, 4]} rotation-y={-Math.PI / 4} scale={[0.25, 6, 1]} />
        <Lightformer form="rect" intensity={6} position={[-4, 0, 3]} rotation-y={Math.PI / 4} scale={[0.3, 7, 1]} color="#3ecc98" />
        <Lightformer form="rect" intensity={3} position={[0, -4, 2]} rotation-x={Math.PI / 2} scale={[7, 1.2, 1]} color="#1f8a66" />
      </Environment>
    </>
  );
}

class ThreeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* sem WebGL ou erro de GPU: a página segue sem a cena */
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

type SceneCanvasProps = Omit<CanvasProps, 'frameloop'> & {
  className?: string;
  /** Mantém a cena animando mesmo fora da tela (padrão: pausa). */
  alwaysOn?: boolean;
};

/**
 * Canvas com as configurações da casa: fundo transparente, DPR limitado
 * (celular não precisa renderizar em 3x) e animação só quando visível.
 */
export function SceneCanvas({ className, alwaysOn, children, ...props }: SceneCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const inView = useInView(wrap);
  const reduced = useReducedMotion();
  const [ok, setOk] = useState<boolean | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => setOk(webglAvailable()), []);

  // Só cria o contexto WebGL quando o espaço da cena aparece de fato (ex.: o
  // painel das telas de login é display:none no celular).
  useEffect(() => {
    const el = wrap.current;
    if (!el || shown) return;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth > 0 && el.offsetHeight > 0) setShown(true);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  // Com as animações pausadas o Canvas só desenha sob demanda, e aí clicar
  // (pulo + moedas) ou arrastar (girar) não mostrava nada. Uma ação do próprio
  // usuário liga os quadros enquanto ele interage e mais 2,5 s depois.
  const [interacting, setInteracting] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(idle.current), []);
  const wake = () => {
    if (!reduced) return;
    clearTimeout(idle.current);
    setInteracting(true);
  };
  const rest = () => {
    if (!reduced) return;
    clearTimeout(idle.current);
    idle.current = setTimeout(() => setInteracting(false), 2500);
  };

  const covered = useSceneStore((s) => s.covered);
  const running = (alwaysOn || (inView && !covered)) && (!reduced || interacting);

  return (
    <div ref={wrap} className={className} onPointerDown={wake} onPointerUp={rest} onPointerCancel={rest} onPointerLeave={rest}>
      {ok && shown && (
        <ThreeBoundary>
          <Canvas
            shadows
            // sem isto o R3F mede e redimensiona a cena a cada pausa da rolagem
            resize={{ scroll: false }}
            dpr={[1, 1.75]}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            frameloop={running ? 'always' : 'demand'}
            {...props}
          >
            <TechClock />
            {children}
          </Canvas>
        </ThreeBoundary>
      )}
    </div>
  );
}
