import { useEffect } from 'react';
import { create } from 'zustand';

/** Cenas em tela cheia que podem ser pedidas de outra tela (busca rápida). */
export type Showcase = 'flight' | 'universe' | 'retrospective';

interface SceneState {
  /**
   * Uma cena em tela cheia está aberta: as de trás param de desenhar, para a
   * placa de vídeo trabalhar só no que se vê.
   */
  covered: boolean;
  setCovered: (covered: boolean) => void;
  /** Quem mostra a cena abre assim que tiver os dados e limpa o pedido. */
  wanted: Showcase | null;
  want: (scene: Showcase | null) => void;
}

export const useSceneStore = create<SceneState>()((set) => ({
  covered: false,
  setCovered: (covered) => set({ covered }),
  wanted: null,
  want: (wanted) => set({ wanted }),
}));

/** Enquanto a tela cheia estiver aberta: cenas de trás paradas e página sem rolar. */
export function useFullScreenScene() {
  const setCovered = useSceneStore((s) => s.setCovered);
  useEffect(() => {
    setCovered(true);
    // a roda do mouse comanda a cena; sem isto ela também rolaria a página atrás
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    return () => {
      setCovered(false);
      root.style.overflow = '';
    };
  }, [setCovered]);
}
