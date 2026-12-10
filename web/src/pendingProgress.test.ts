// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(lerPendente(1, ruim)).toBeNull();
    expect(() => apagarPendente(1, ruim)).not.toThrow();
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
    expect(send).toHaveBeenCalledWith(1, { positionSec: 10, durationSec: 600 });
    expect(send).toHaveBeenCalledWith(2, { positionSec: 20, durationSec: 600 });
    expect(r).toEqual({ enviados: 2, falhas: 0 });
    expect(listarPendentes()).toEqual([]);
  });

  it('na falha mantém a chave e segue para as outras', async () => {
    salvarPendente(1, p(10));
    salvarPendente(2, p(20));
    const send = vi.fn(async (id: number) => {
      if (id === 1) throw new Error('rede');
    });
    const r = await enviarPendentes(send);
    expect(r).toEqual({ enviados: 1, falhas: 1 });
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
});
