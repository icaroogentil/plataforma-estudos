// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PREFIXO,
  TEMA_PADRAO,
  lerMudo,
  lerTema,
  lerVelocidade,
  lerVolume,
  salvarMudo,
  salvarTema,
  salvarVelocidade,
  salvarVolume,
} from './prefs';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('prefs: tema', () => {
  it('usa o prefixo estudos.', () => {
    expect(PREFIXO).toBe('estudos.');
  });

  it('sem valor salvo, o padrão é auto', () => {
    expect(TEMA_PADRAO).toBe('auto');
    expect(lerTema()).toBe('auto');
  });

  it('grava e lê cada valor válido', () => {
    for (const t of ['auto', 'claro', 'escuro'] as const) {
      salvarTema(t);
      expect(localStorage.getItem('estudos.tema')).toBe(t);
      expect(lerTema()).toBe(t);
    }
  });

  it('valor inválido volta ao padrão', () => {
    localStorage.setItem('estudos.tema', 'roxo');
    expect(lerTema()).toBe('auto');
  });

  it('localStorage que lança erro não quebra a leitura nem a gravação', () => {
    const quebrado = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('cheio');
      },
    };
    expect(lerTema(quebrado)).toBe('auto');
    expect(() => salvarTema('escuro', quebrado)).not.toThrow();
  });
});

const quebrado = {
  getItem: () => {
    throw new Error('bloqueado');
  },
  setItem: () => {
    throw new Error('cheio');
  },
};

describe('prefs: velocidade', () => {
  it('padrão 1; grava e lê valores válidos', () => {
    expect(lerVelocidade()).toBe(1);
    salvarVelocidade(1.25);
    expect(localStorage.getItem('estudos.velocidade')).toBe('1.25');
    expect(lerVelocidade()).toBe(1.25);
    salvarVelocidade(0.5);
    expect(lerVelocidade()).toBe(0.5);
    salvarVelocidade(3);
    expect(lerVelocidade()).toBe(3);
  });

  it('valor inválido ou fora de 0,5–3 volta ao padrão', () => {
    for (const ruim of ['abc', '', '0.4', '3.1', 'NaN', 'Infinity', '-1']) {
      localStorage.setItem('estudos.velocidade', ruim);
      expect(lerVelocidade()).toBe(1);
    }
  });

  it('não grava valor fora do intervalo', () => {
    salvarVelocidade(5);
    expect(localStorage.getItem('estudos.velocidade')).toBeNull();
  });

  it('storage que lança erro não quebra', () => {
    expect(lerVelocidade(quebrado)).toBe(1);
    expect(() => salvarVelocidade(2, quebrado)).not.toThrow();
  });
});

describe('prefs: volume e mudo', () => {
  it('volume: padrão 1, grava/lê 0–1, inválido volta ao padrão', () => {
    expect(lerVolume()).toBe(1);
    salvarVolume(0.4);
    expect(lerVolume()).toBe(0.4);
    salvarVolume(0);
    expect(lerVolume()).toBe(0);
    for (const ruim of ['2', '-0.1', 'x', '']) {
      localStorage.setItem('estudos.volume', ruim);
      expect(lerVolume()).toBe(1);
    }
  });

  it('mudo: padrão false, grava/lê, inválido volta ao padrão', () => {
    expect(lerMudo()).toBe(false);
    salvarMudo(true);
    expect(localStorage.getItem('estudos.mudo')).toBe('true');
    expect(lerMudo()).toBe(true);
    salvarMudo(false);
    expect(lerMudo()).toBe(false);
    localStorage.setItem('estudos.mudo', 'talvez');
    expect(lerMudo()).toBe(false);
  });

  it('storage que lança erro não quebra', () => {
    expect(lerVolume(quebrado)).toBe(1);
    expect(lerMudo(quebrado)).toBe(false);
    expect(() => salvarVolume(0.5, quebrado)).not.toThrow();
    expect(() => salvarMudo(true, quebrado)).not.toThrow();
  });
});
