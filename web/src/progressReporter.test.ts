import { describe, expect, it, vi } from 'vitest';
import { backoffMs, createProgressReporter } from './progressReporter';

describe('createProgressReporter', () => {
  it('envia no máximo uma vez por intervalo', () => {
    let t = 0;
    const send = vi.fn();
    const r = createProgressReporter(send, 10_000, () => t);
    r.tick(1, 100);
    expect(send).not.toHaveBeenCalled();
    t = 9_999;
    r.tick(2, 100);
    expect(send).not.toHaveBeenCalled();
    t = 10_000;
    r.tick(3, 100);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(3, 100, 10_000); // terceiro argumento: momento da observação
    t = 15_000;
    r.tick(4, 100);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('flush envia sempre e reinicia o intervalo', () => {
    let t = 0;
    const send = vi.fn();
    const r = createProgressReporter(send, 10_000, () => t);
    t = 3_000;
    r.flush(7, 100);
    expect(send).toHaveBeenCalledWith(7, 100, 3_000);
    t = 12_999;
    r.tick(8, 100);
    expect(send).toHaveBeenCalledTimes(1);
    t = 13_000;
    r.tick(9, 100);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('backoffMs', () => {
  it('dobra a cada tentativa, de 5 s até o teto de 60 s', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([5000, 10000, 20000, 40000, 60000, 60000, 60000]);
  });
});
