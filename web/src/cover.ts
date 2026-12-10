/** Pares [fundo, texto] da capa gerada; contraste >= 7 nos dois temas (verificado em cover.test.ts). */
export const COVER_PALETTES = {
  light: [
    ['#DDE8DF', '#24402E'],
    ['#DCE4EE', '#233A55'],
    ['#F2DDD3', '#5A2A18'],
    ['#F1E6C8', '#4D3A0A'],
    ['#E8DCEA', '#43284A'],
    ['#ECE6DA', '#3F382B'],
  ],
  dark: [
    ['#24402E', '#DDE8DF'],
    ['#233A55', '#DCE4EE'],
    ['#5A2A18', '#F2DDD3'],
    ['#4D3A0A', '#F1E6C8'],
    ['#43284A', '#E8DCEA'],
    ['#3F382B', '#ECE6DA'],
  ],
} as const;

const IGNORADAS = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'curso']);

function normaliza(nome: string): string {
  return nome.trim().toLowerCase();
}

/** FNV-1a de 32 bits: estável entre execuções e plataformas. */
function hash(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface Cover {
  initials: string;
  /** 0..5: par de cores. */
  index: number;
  /** 0..2: variação de forma (raio do canto). */
  shape: number;
}

export function coverFor(nome: string): Cover {
  const palavras = normaliza(nome).split(/\s+/).filter(Boolean);
  const significativas = palavras.filter((p) => !IGNORADAS.has(p));
  const base = significativas.length > 0 ? significativas : palavras;
  const initials = base.slice(0, 2).map((p) => Array.from(p)[0]!.toUpperCase()).join('') || '?';
  const h = hash(palavras.join(' '));
  return { initials, index: h % 6, shape: Math.floor(h / 6) % 3 };
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0]! + 0.7152 * canais[1]! + 0.0722 * canais[2]!;
}

/** Razão de contraste WCAG entre duas cores #RRGGBB. */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}
