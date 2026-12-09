import { describe, expect, it, vi } from 'vitest';
import { createProgressReporter } from './progressReporter';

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
    expect(send).toHaveBeenLastCalledWith(3, 100);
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
    expect(send).toHaveBeenCalledWith(7, 100);
    t = 12_999;
    r.tick(8, 100);
    expect(send).toHaveBeenCalledTimes(1);
    t = 13_000;
    r.tick(9, 100);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
