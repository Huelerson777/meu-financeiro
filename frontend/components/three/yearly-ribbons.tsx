'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, PresentationControls, RoundedBox } from '@react-three/drei';
import { CatmullRomCurve3, MathUtils, Shape, Vector3, type Group, type PerspectiveCamera } from 'three';
import { formatCurrency } from '@/utils/currency';
import { palette } from './palette';
import { SlabMaterial, TechMaterial } from './tech';
import { SceneLabel } from './scene-label';
import { SceneCanvas, StudioLights, useReducedMotion } from './stage';

/*
 * "Evolução Anual" em 3D: cada série (receitas, despesas, investido) vira uma
 * fita — a área sob a curva do ano, extrudada em profundidade. A série que
 * chega mais alto fica no fundo, para não esconder as outras. Passar o mouse
 * (ou tocar) marca o mês e mostra os valores; arrastar gira. Os botões de
 * série do card ligam/desligam cada fita.
 */

export type RibbonSeries = {
  key: string;
  label: string;
  color: string;
  values: number[];
};

const { damp } = MathUtils;
const GAP = 0.56; // distância entre meses (mesma escala das barras do "Seu mês em 3D")
const H = 2.2; // altura do maior valor
const DEPTH = 0.32; // espessura de cada fita
const LANES = [-0.75, 0, 0.75]; // fundo → frente
const BASE_Y = -1.1;
// rótulos dos meses logo à frente da fita da frente (mais longe, a perspectiva os afasta das fitas)
const LABEL_Z = LANES[LANES.length - 1] + DEPTH / 2 + 0.22;

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none whitespace-nowrap rounded-xl border border-border/70 bg-card/95 px-3 py-2 shadow-lift backdrop-blur">
      {children}
    </div>
  );
}

/** Contorno da área sob a curva suave dos 12 meses (base em y = 0). */
function useAreaShape(values: number[], max: number, width: number) {
  return useMemo(() => {
    const pts = values.map((v, i) => new Vector3(-width / 2 + i * GAP, Math.max(0.02, (v / max) * H), 0));
    if (pts.length === 1) pts.push(pts[0].clone().setX(pts[0].x + 0.01));
    const curve = new CatmullRomCurve3(pts, false, 'centripetal');
    const s = new Shape();
    s.moveTo(pts[0].x, 0);
    // a curva suave pode "afundar" entre dois pontos baixos: nunca abaixo da base
    curve.getPoints(values.length * 12).forEach((p) => s.lineTo(p.x, Math.max(0.02, p.y)));
    s.lineTo(pts[pts.length - 1].x, 0);
    s.closePath();
    return s;
  }, [values, max, width]);
}

function Ribbon({
  series,
  lane,
  max,
  width,
  shown,
  delay,
  still,
}: {
  series: RibbonSeries;
  lane: number;
  max: number;
  width: number;
  shown: boolean;
  delay: number;
  still: boolean;
}) {
  const ref = useRef<Group>(null);
  const t = useRef(0);
  const shape = useAreaShape(series.values, max, width);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current += dt;
    const target = shown && (still || t.current > delay) ? 1 : 0.001;
    const s = still ? target : damp(g.scale.y, target, 6, Math.min(dt, 0.1));
    g.scale.y = Math.max(s, 0.001);
    g.visible = g.scale.y > 0.01;
  });
  return (
    <group ref={ref} position={[0, 0.05, lane - DEPTH / 2]} scale={[1, still && shown ? 1 : 0.001, 1]}>
      <mesh castShadow receiveShadow>
        <extrudeGeometry
          args={[
            shape,
            {
              depth: DEPTH,
              bevelEnabled: true,
              bevelThickness: 0.02,
              bevelSize: 0.015,
              bevelSegments: 2,
              curveSegments: 12,
            },
          ]}
        />
        <TechMaterial color={series.color} glow={series.color} lines={7} lineStrength={0.5} rim={0.8} scan={0} />
      </mesh>
    </group>
  );
}

function Ribbons({ series, months, hidden }: { series: RibbonSeries[]; months: string[]; hidden: string[] }) {
  const still = useReducedMotion();
  const root = useRef<Group>(null);
  const [hover, setHover] = useState<number | null>(null);
  const width = (months.length - 1) * GAP;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  // cena estreita (celular, coluna do Início): só a inicial do mês, senão os nomes se embolam
  const narrow = useThree((s) => s.size.width) < 520;

  // Quem chega mais alto vai para o fundo. A ordem não muda ao ligar/desligar
  // uma série, para as fitas não trocarem de lugar.
  const ordered = useMemo(() => [...series].sort((a, b) => Math.max(0, ...b.values) - Math.max(0, ...a.values)), [series]);
  const visible = ordered.filter((s) => !hidden.includes(s.key));

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    e.stopPropagation();
    if (!root.current) return;
    const local = root.current.worldToLocal(e.point.clone());
    const i = Math.round((local.x + width / 2) / GAP);
    return Math.min(months.length - 1, Math.max(0, i));
  };

  const hx = hover !== null ? -width / 2 + hover * GAP : 0;
  const top = hover !== null ? Math.max(0, ...visible.map((s) => s.values[hover] ?? 0)) : 0;

  return (
    <group ref={root} position={[0, BASE_Y, 0]}>
      <RoundedBox args={[width + 0.9, 0.08, 2.5]} radius={0.04} smoothness={3} receiveShadow>
        <SlabMaterial />
      </RoundedBox>

      {ordered.map((s, i) => (
        <Ribbon key={s.key} series={s} lane={LANES[i] ?? 0} max={max} width={width} shown={!hidden.includes(s.key)} delay={0.12 * i} still={still} />
      ))}

      {/* área de "mira" invisível: o mês mais perto do ponteiro */}
      <mesh
        position={[0, H / 2 + 0.1, 0]}
        visible={false}
        onPointerMove={(e) => {
          const i = pick(e);
          if (i !== undefined) setHover(i);
          document.body.style.cursor = 'crosshair';
        }}
        onPointerOut={() => {
          setHover(null);
          document.body.style.cursor = '';
        }}
        onClick={(e) => {
          const i = pick(e);
          if (i !== undefined) setHover((h) => (h === i ? null : i)); // toque no celular
        }}
      >
        <boxGeometry args={[width + 0.6, H + 0.4, 2.4]} />
      </mesh>

      {hover !== null && (
        <>
          {/* lâmina marcando o mês */}
          <mesh position={[hx, H / 2 + 0.06, 0]}>
            <boxGeometry args={[0.025, H + 0.1, 2.2]} />
            <meshBasicMaterial color={palette.emeraldLight} transparent opacity={0.22} depthWrite={false} />
          </mesh>
          {/* ponto no topo de cada fita */}
          {visible.map((s) => {
            const lane = LANES[ordered.indexOf(s)] ?? 0;
            const y = Math.max(0.02, ((s.values[hover] ?? 0) / max) * H) + 0.05;
            return (
              <mesh key={s.key} position={[hx, y + 0.04, lane]}>
                <sphereGeometry args={[0.07, 16, 12]} />
                <meshStandardMaterial color={s.color} emissive={s.color} emissiveIntensity={0.35} />
              </mesh>
            );
          })}
          <SceneLabel position={[hx, Math.min((top / max) * H + 0.75, H + 0.55), 0]} zIndex={20}>
            <Label>
              <span className="mb-1 block text-xs font-semibold text-muted-foreground">{months[hover]}</span>
              {visible.length === 0 ? (
                <span className="text-xs text-muted-foreground">Nenhuma série ligada</span>
              ) : (
                [...visible].reverse().map((s) => (
                  <span key={s.key} className="flex items-center justify-between gap-4 text-sm">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </span>
                    <span className="font-num font-bold text-foreground">{formatCurrency(s.values[hover] ?? 0)}</span>
                  </span>
                ))
              )}
            </Label>
          </SceneLabel>
        </>
      )}

      {months.map((m, i) => (
        <SceneLabel key={m + i} position={[-width / 2 + i * GAP, 0.06, LABEL_Z]} zIndex={10}>
          <span className={`text-[10px] font-semibold uppercase ${hover === i ? 'text-foreground' : 'text-muted-foreground'}`}>{m.slice(0, narrow ? 1 : 3)}</span>
        </SceneLabel>
      ))}
    </group>
  );
}

const VIEW_DIR = new Vector3(0, 1.7, 6.2); // de onde a câmera olha (direção e distância mínima)
const TARGET = new Vector3(0, -0.2, 0);

/**
 * Afasta a câmera até o ano inteiro caber na largura da cena: no celular e
 * na coluna estreita do Início, a distância fixa cortava os meses das pontas.
 */
function FitCamera({ months }: { months: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const halfWidth = ((months - 1) * GAP + 1.2) / 2; // fitas + folga dos rótulos
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const needed = halfWidth / (tanHalf * aspect) + 1.4; // + metade da profundidade da base
    const distance = Math.max(VIEW_DIR.length(), needed);
    camera.position.copy(VIEW_DIR).setLength(distance).add(TARGET);
    camera.lookAt(TARGET);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, aspect, months, invalidate]);
  return null;
}

export default function YearlyRibbons({
  className,
  series,
  months,
  hidden,
}: {
  className?: string;
  series: RibbonSeries[];
  months: string[];
  hidden: string[];
}) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 1.5, 6.2], fov: 40 }} onPointerMissed={() => (document.body.style.cursor = '')}>
      <FitCamera months={months.length} />
      <StudioLights />
      <PresentationControls global={false} cursor={false} snap polar={[-0.25, 0.3]} azimuth={[-0.8, 0.8]} speed={1.3}>
        <Ribbons series={series} months={months} hidden={hidden} />
      </PresentationControls>
      <ContactShadows position={[0, BASE_Y - 0.02, 0]} opacity={0.3} scale={12} blur={2.4} far={3} />
    </SceneCanvas>
  );
}
