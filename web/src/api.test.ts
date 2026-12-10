import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError, api, recusaDefinitiva } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  it('resposta de erro lança HttpError com o status (mensagem "<status> <statusText>")', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) })));
    const erro = await api.lesson(1).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(HttpError);
    expect(erro).toBeInstanceOf(Error);
    expect((erro as HttpError).status).toBe(404);
    expect((erro as Error).message).toBe('404 Not Found');
  });

  it('recusaDefinitiva: só 4xx, menos 408 e 429; erro de rede não é', () => {
    expect([400, 404, 409, 422].map((s) => recusaDefinitiva(new HttpError(s, '')))).toEqual([true, true, true, true]);
    expect([408, 429, 500, 503].map((s) => recusaDefinitiva(new HttpError(s, '')))).toEqual([false, false, false, false]);
    expect(recusaDefinitiva(new TypeError('Failed to fetch'))).toBe(false);
  });
});
