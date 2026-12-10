import { describe, expect, it } from 'vitest';
import { contrastRatio, COVER_PALETTES, coverFor } from './cover';

describe('coverFor', () => {
  it('é determinística: o mesmo nome dá sempre a mesma capa', () => {
    expect(coverFor('Curso Exemplo')).toEqual(coverFor('Curso Exemplo'));
    expect(coverFor('  curso EXEMPLO ')).toEqual(coverFor('Curso Exemplo'));
  });

  it('usa um índice de paleta válido e espalha nomes diferentes', () => {
    const nomes = ['Inglês Básico', 'Cálculo I', 'Culinária', 'Redes de Computadores', 'Violão', 'História Antiga', 'Álgebra Linear', 'Fotografia'];
    const indices = new Set(nomes.map((n) => coverFor(n).index));
    for (const i of indices) {
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(COVER_PALETTES.light.length);
    }
    expect(indices.size).toBeGreaterThan(2);
  });

  it('iniciais: 2 primeiras palavras significativas, ignorando de/do/da/e/curso', () => {
    expect(coverFor('Curso de Inglês Básico').initials).toBe('IB');
    expect(coverFor('Redes e Segurança').initials).toBe('RS');
    expect(coverFor('Violão').initials).toBe('V');
    expect(coverFor('Curso').initials).toBe('C');
    expect(coverFor('  ').initials).toBe('?');
  });
});

describe('COVER_PALETTES', () => {
  it('as 6 combinações dos dois temas têm contraste texto/fundo >= 7', () => {
    for (const tema of ['light', 'dark'] as const) {
      expect(COVER_PALETTES[tema]).toHaveLength(6);
      for (const [bg, fg] of COVER_PALETTES[tema]) {
        expect(contrastRatio(bg, fg)).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('contrastRatio: preto sobre branco = 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });
});
