// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from './api';
import { apagarPendente, enviarPendentes, lerPendente, listarPendentes, salvarPendente } from './pendingProgress';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const p = (positionSec: number, atualizadoEm = 1000) => ({ positionSec, durationSec: 600, atualizadoEm });

describe('pendingProgress', () => {
  it('grava sob estudos.pendente.<aulaId> e lê de volta', () => {
    salvarPendente(7, p(42));
    expect(JSON.parse(localStorage.getItem('estudos.pendente.7')!)).toEqual(p(42));
    expect(lerPendente(7)).toEqual(p(42));
    expect(lerPendente(8)).toBeNull();
  });

  it('guarda só o mais recente por aula', () => {
    salvarPendente(7, p(10, 1));
    salvarPendente(7, p(20, 2));
    expect(lerPendente(7)).toEqual(p(20, 2));
  });

  it('um ponto mais velho não sobrescreve o mais novo (falhas fora de ordem); empate grava', () => {
    salvarPendente(7, p(220, 20));
    salvarPendente(7, p(210, 10));
    expect(lerPendente(7)).toEqual(p(220, 20));
    salvarPendente(7, p(230, 20));
    expect(lerPendente(7)).toEqual(p(230, 20));
  });

  it('listarPendentes apaga chaves pendentes inválidas ou ilegíveis, sem lançar', () => {
    salvarPendente(1, p(10));
    localStorage.setItem('estudos.pendente.2', '{não é json');
    localStorage.setItem('estudos.pendente.3', JSON.stringify({ positionSec: -1, durationSec: 600, atualizadoEm: 1 }));
    localStorage.setItem('estudos.pendente.abc', JSON.stringify(p(5)));
    localStorage.setItem('estudos.outra', 'fica');
    expect(listarPendentes()).toEqual([{ lessonId: 1, ...p(10) }]);
    expect(Object.keys(localStorage).sort()).toEqual(['estudos.outra', 'estudos.pendente.1']);
  });

  it('apagar remove a chave', () => {
    salvarPendente(7, p(42));
    apagarPendente(7);
    expect(localStorage.getItem('estudos.pendente.7')).toBeNull();
  });

  it('lista só as chaves de pendentes, ignora lixo', () => {
    salvarPendente(1, p(1));
    salvarPendente(2, p(2));
    localStorage.setItem('estudos.tema', 'auto');
    localStorage.setItem('estudos.pendente.3', '{lixo');
    localStorage.setItem('estudos.pendente.abc', JSON.stringify(p(1)));
    localStorage.setItem('estudos.pendente.4', JSON.stringify({ positionSec: 'x' }));
    expect(listarPendentes().map((x) => x.lessonId).sort()).toEqual([1, 2]);
  });

  it('storage que lança erro não quebra', () => {
    const ruim = {
      getItem: () => { throw new Error('x'); },
      setItem: () => { throw new Error('x'); },
      removeItem: () => { throw new Error('x'); },
      key: () => { throw new Error('x'); },
      get length(): number { throw new Error('x'); },
    } as unknown as Storage;
    expect(() => salvarPendente(1, p(1), ruim)).not.toThrow();
    expect(lerPendente(1, ruim)).toEqual(p(1)); // o storage não grava: vale a reserva em memória
    expect(() => apagarPendente(1, ruim)).not.toThrow();
    expect(lerPendente(1, ruim)).toBeNull();
    expect(listarPendentes(ruim)).toEqual([]);
    expect(listarPendentes(null)).toEqual([]);
  });
});

describe('enviarPendentes', () => {
  it('envia cada pendente e apaga a chave no sucesso', async () => {
    salvarPendente(1, p(10));
    salvarPendente(2, p(20));
    const send = vi.fn().mockResolvedValue(undefined);
    const r = await enviarPendentes(send);
    // a idade da observação vai junto: o servidor ignora o pendente se já tiver algo mais novo
    expect(send).toHaveBeenCalledWith(1, { positionSec: 10, durationSec: 600, observedAgoMs: expect.any(Number) }, 1000);
    expect(send).toHaveBeenCalledWith(2, { positionSec: 20, durationSec: 600, observedAgoMs: expect.any(Number) }, 1000);
    expect(r).toEqual({ enviados: 2, falhas: 0, descartados: 0 });
    expect(listarPendentes()).toEqual([]);
  });

  it('na falha mantém a chave e segue para as outras', async () => {
    salvarPendente(1, p(10));
    salvarPendente(2, p(20));
    const send = vi.fn(async (id: number) => {
      if (id === 1) throw new Error('rede');
    });
    const r = await enviarPendentes(send);
    expect(r).toEqual({ enviados: 1, falhas: 1, descartados: 0 });
    expect(lerPendente(1)).toEqual(p(10));
    expect(lerPendente(2)).toBeNull();
  });

  it('não apaga um pendente mais novo gravado durante o envio', async () => {
    salvarPendente(1, p(10, 1));
    const send = vi.fn(async () => {
      salvarPendente(1, p(99, 2));
    });
    await enviarPendentes(send);
    expect(lerPendente(1)).toEqual(p(99, 2));
  });

  it('recusa definitiva do servidor (4xx, menos 408 e 429) descarta o pendente', async () => {
    for (const [id, status] of [[1, 400], [2, 404], [3, 409]]) salvarPendente(id, p(id * 10));
    const send = vi.fn(async (_id: number) => {
      throw new HttpError(_id === 1 ? 400 : _id === 2 ? 404 : 409, 'Erro');
    });
    const r = await enviarPendentes(send);
    expect(r).toEqual({ enviados: 0, falhas: 0, descartados: 3 });
    expect(listarPendentes()).toEqual([]);
  });

  it('erro de rede, 5xx, 408 e 429 mantêm o pendente para nova tentativa', async () => {
    const erros: Record<number, unknown> = { 1: new TypeError('rede'), 2: new HttpError(500, 'Erro'), 3: new HttpError(408, 'Erro'), 4: new HttpError(429, 'Erro') };
    for (const id of [1, 2, 3, 4]) salvarPendente(id, p(id));
    const r = await enviarPendentes(async (id) => {
      throw erros[id];
    });
    expect(r).toEqual({ enviados: 0, falhas: 4, descartados: 0 });
    expect(listarPendentes().map((x) => x.lessonId).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('pendente válido', () => {
  it('rejeita posição/duração negativas ou não numéricas', () => {
    localStorage.setItem('estudos.pendente.1', JSON.stringify({ positionSec: -5, durationSec: 600, atualizadoEm: 1 }));
    localStorage.setItem('estudos.pendente.2', JSON.stringify({ positionSec: 5, durationSec: -1, atualizadoEm: 1 }));
    localStorage.setItem('estudos.pendente.3', JSON.stringify({ positionSec: 5, durationSec: 600, atualizadoEm: -1 }));
    localStorage.setItem('estudos.pendente.4', JSON.stringify({ positionSec: 5, durationSec: 600, atualizadoEm: 1 }));
    expect(lerPendente(1)).toBeNull();
    expect(lerPendente(2)).toBeNull();
    expect(lerPendente(3)).toBeNull();
    expect(listarPendentes().map((x) => x.lessonId)).toEqual([4]);
  });
});

describe('reserva em memória (storage que não grava)', () => {
  it('guarda o último corpo, lista e envia mesmo sem localStorage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    salvarPendente(31, p(10, 5));
    salvarPendente(31, p(20, 6));
    expect(localStorage.length).toBe(0);
    expect(lerPendente(31)).toEqual(p(20, 6));
    expect(listarPendentes()).toEqual([{ lessonId: 31, ...p(20, 6) }]);
    const send = vi.fn().mockRejectedValueOnce(new TypeError('rede')).mockResolvedValue(undefined);
    expect((await enviarPendentes(send)).falhas).toBe(1);
    expect(lerPendente(31)).toEqual(p(20, 6)); // falhou: continua na fila
    expect(await enviarPendentes(send)).toEqual({ enviados: 1, falhas: 0, descartados: 0 });
    expect(listarPendentes()).toEqual([]);
  });
});
