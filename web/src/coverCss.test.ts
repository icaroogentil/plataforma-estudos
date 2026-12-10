/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COVER_PALETTES } from './cover';

const css = readFileSync(new URL('./styles/library.css', import.meta.url), 'utf8');

function bloco(seletor: RegExp): string {
  const m = css.match(new RegExp(seletor.source + String.raw`\s*\{([^}]*)\}`));
  expect(m, `bloco ${seletor} existe`).not.toBeNull();
  return m![1]!;
}

describe('library.css: variáveis da capa gerada', () => {
  const temas = {
    light: bloco(/:root,\s*:root\[data-theme="light"\]/),
    dark: bloco(/:root\[data-theme="dark"\]/),
  };
  for (const tema of ['light', 'dark'] as const) {
    it(`tema ${tema}: as 6 capas batem com COVER_PALETTES`, () => {
      COVER_PALETTES[tema].forEach(([bg, fg], i) => {
        const n = i + 1;
        expect(temas[tema]).toMatch(new RegExp(`--cover-${n}-bg:\\s*${bg}\\b`, 'i'));
        expect(temas[tema]).toMatch(new RegExp(`--cover-${n}-fg:\\s*${fg}\\b`, 'i'));
      });
    });
  }
});
