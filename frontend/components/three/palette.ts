/*
 * Cores fixas das cenas 3D. Seguem a paleta "papel + esmeralda" do site, mas
 * não mudam com o tema: os objetos são "coisas" (moeda, cartão, cofrinho) e
 * devem parecer os mesmos no claro e no escuro.
 */
export const palette = {
  emeraldDeep: '#0b4a39',
  emerald: '#10604a',
  emeraldMid: '#1f8a66',
  emeraldLight: '#3ecc98',
  mint: '#9fe7c8',
  paper: '#f7f4ee',
  ink: '#13201c',
  gold: '#e2b04a',
  goldDeep: '#b9862a',
  // corpos "tech": grafite esverdeado e titânio, com a luz esmeralda por cima
  graphite: '#14261f',
  graphiteDeep: '#0b1713',
  titanium: '#7f968d',
} as const;

/** Tons para gráficos (do mais forte ao mais claro). */
export const chartShades = [palette.emerald, palette.emeraldMid, palette.emeraldLight, palette.mint, palette.gold];

/** Cor de categoria utilizável no 3D: só hex; o resto cai na paleta da casa (mesma regra na legenda). */
export const sliceColor = (c: string | null | undefined, i: number) =>
  c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : chartShades[i % chartShades.length];
