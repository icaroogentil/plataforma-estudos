// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_PROXIMA_PADRAO,
  PREFIXO,
  TEMA_PADRAO,
  lerAbertos,
  lerAutoProxima,
  lerMudo,
  lerOcultarConcluidas,
  lerTeatro,
  lerTema,
  lerVelocidade,
  lerVolume,
  salvarAbertos,
  salvarAutoProxima,
  salvarMudo,
  salvarOcultarConcluidas,
  salvarTeatro,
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

describe('prefs: módulos abertos por curso', () => {
  it('sem valor salvo devolve null (primeira visita)', () => {
    expect(lerAbertos(5)).toBeNull();
  });

  it('grava e lê a lista na chave estudos.abertos.<cursoId>, separada por curso', () => {
    salvarAbertos(5, [2, 7]);
    expect(localStorage.getItem('estudos.abertos.5')).toBe('[2,7]');
    expect(lerAbertos(5)).toEqual([2, 7]);
    expect(lerAbertos(6)).toBeNull();
  });

  it('lista vazia salva é diferente de nunca salvo', () => {
    salvarAbertos(5, []);
    expect(lerAbertos(5)).toEqual([]);
  });

  it('valor corrompido ou com tipos errados volta a null', () => {
    for (const ruim of ['', 'abc', '{"a":1}', '[1,"x"]', '[1.5]', 'null']) {
      localStorage.setItem('estudos.abertos.5', ruim);
      expect(lerAbertos(5)).toBeNull();
    }
  });

  it('storage que lança erro não quebra', () => {
    expect(lerAbertos(5, quebrado)).toBeNull();
    expect(() => salvarAbertos(5, [1], quebrado)).not.toThrow();
  });
});

describe('prefs: próxima aula automática', () => {
  it('o padrão é ligada', () => {
    expect(AUTO_PROXIMA_PADRAO).toBe(true);
    expect(lerAutoProxima()).toBe(true);
  });

  it('grava e lê na chave estudos.autoProxima', () => {
    salvarAutoProxima(false);
    expect(localStorage.getItem('estudos.autoProxima')).toBe('false');
    expect(lerAutoProxima()).toBe(false);
    salvarAutoProxima(true);
    expect(lerAutoProxima()).toBe(true);
  });

  it('valor inválido volta ao padrão e storage que lança erro não quebra', () => {
    localStorage.setItem('estudos.autoProxima', 'talvez');
    expect(lerAutoProxima()).toBe(true);
    expect(lerAutoProxima(quebrado)).toBe(true);
    expect(() => salvarAutoProxima(false, quebrado)).not.toThrow();
  });
});

describe('prefs: ocultar concluídas por curso', () => {
  it('o padrão é desligado', () => {
    expect(lerOcultarConcluidas(5)).toBe(false);
  });

  it('grava e lê na chave estudos.ocultarConcluidas.<cursoId>, separada por curso', () => {
    salvarOcultarConcluidas(5, true);
    expect(localStorage.getItem('estudos.ocultarConcluidas.5')).toBe('true');
    expect(lerOcultarConcluidas(5)).toBe(true);
    expect(lerOcultarConcluidas(6)).toBe(false);
    salvarOcultarConcluidas(5, false);
    expect(lerOcultarConcluidas(5)).toBe(false);
  });

  it('valor inválido volta ao padrão', () => {
    for (const ruim of ['', 'sim', '1', 'null']) {
      localStorage.setItem('estudos.ocultarConcluidas.5', ruim);
      expect(lerOcultarConcluidas(5)).toBe(false);
    }
  });

  it('id de curso que não é inteiro seguro não lê nem grava (chave segura)', () => {
    for (const ruim of [Number.NaN, 1.5, -1, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      salvarOcultarConcluidas(ruim, true);
      expect(lerOcultarConcluidas(ruim)).toBe(false);
    }
    expect(localStorage.length).toBe(0);
  });

  it('storage que lança erro não quebra', () => {
    expect(lerOcultarConcluidas(5, quebrado)).toBe(false);
    expect(() => salvarOcultarConcluidas(5, true, quebrado)).not.toThrow();
  });
});

describe('modo teatro', () => {
  afterEach(() => localStorage.clear());

  it('padrão false, persiste em estudos.teatro e ignora valor inválido', () => {
    expect(lerTeatro()).toBe(false);
    salvarTeatro(true);
    expect(localStorage.getItem('estudos.teatro')).toBe('true');
    expect(lerTeatro()).toBe(true);
    localStorage.setItem('estudos.teatro', 'talvez');
    expect(lerTeatro()).toBe(false);
  });

  it('storage que lança erro não quebra', () => {
    const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lerTeatro(quebrado)).toBe(false);
    expect(() => salvarTeatro(true, quebrado)).not.toThrow();
  });
});
