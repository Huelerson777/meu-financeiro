import { create } from 'zustand';

/**
 * Uma cena em tela cheia está aberta: as de trás param de desenhar, para a
 * placa de vídeo trabalhar só no que se vê.
 */
export const useSceneStore = create<{ covered: boolean; setCovered: (covered: boolean) => void }>()((set) => ({
  covered: false,
  setCovered: (covered) => set({ covered }),
}));
