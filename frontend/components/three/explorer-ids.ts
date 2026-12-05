// Fica fora de explorer-scene.tsx de propósito: importar isto não puxa o three.js.
export const explorerOrder = ['piggy', 'card', 'coins', 'bars', 'donut'] as const;
export type ExplorerId = (typeof explorerOrder)[number];
