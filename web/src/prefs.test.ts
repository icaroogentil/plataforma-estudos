// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREFIXO, TEMA_PADRAO, lerTema, salvarTema } from './prefs';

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
