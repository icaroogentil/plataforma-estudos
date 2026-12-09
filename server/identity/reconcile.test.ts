import { describe, expect, it } from 'vitest';
import { reconcile } from './reconcile';

describe('reconcile', () => {
  it('mantém o id quando o caminho é o mesmo', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], [{ path: 'a.mp4', fingerprint: 'x' }]);
    expect(r.idByPath.get('a.mp4')).toBe(1);
    expect(r.missingIds).toEqual([]);
  });

  it('mantém o id quando o caminho é o mesmo mesmo com conteúdo novo', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], [{ path: 'a.mp4', fingerprint: 'y' }]);
    expect(r.idByPath.get('a.mp4')).toBe(1);
  });

  it('reconhece renomeação ou movimentação pela impressão digital única', () => {
    const r = reconcile([{ id: 7, path: 'velho.mp4', fingerprint: 'fp' }], [{ path: 'novo/nome.mp4', fingerprint: 'fp' }]);
    expect(r.idByPath.get('novo/nome.mp4')).toBe(7);
    expect(r.missingIds).toEqual([]);
  });

  it('trata arquivo sem correspondência como novo', () => {
    const r = reconcile([], [{ path: 'a.mp4', fingerprint: 'x' }]);
    expect(r.idByPath.get('a.mp4')).toBeNull();
  });

  it('marca como ausente o que sumiu sem correspondência', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], []);
    expect(r.missingIds).toEqual([1]);
  });

  it('não transfere quando a impressão digital é ambígua (arquivos idênticos)', () => {
    const r = reconcile(
      [
        { id: 1, path: 'a.mp4', fingerprint: 'igual' },
        { id: 2, path: 'b.mp4', fingerprint: 'igual' },
      ],
      [
        { path: 'c.mp4', fingerprint: 'igual' },
        { path: 'd.mp4', fingerprint: 'igual' },
      ],
    );
    expect(r.idByPath.get('c.mp4')).toBeNull();
    expect(r.idByPath.get('d.mp4')).toBeNull();
    expect(r.missingIds.sort()).toEqual([1, 2]);
  });

  it('reaproveita um registro ausente que reapareceu em outro caminho', () => {
    const r = reconcile([{ id: 3, path: 'sumiu.mp4', fingerprint: 'fp' }], [{ path: 'voltou.mp4', fingerprint: 'fp' }]);
    expect(r.idByPath.get('voltou.mp4')).toBe(3);
  });
});
