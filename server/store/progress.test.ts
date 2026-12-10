import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import { seedCourse } from './fixtures';
import { getProgress, saveProgress } from './progress';

const setup = () => {
  const db = openDb(':memory:');
  seedCourse(db);
  return db;
};

describe('saveProgress', () => {
  it('grava o ponto sem concluir abaixo de 90%', () => {
    const db = setup();
    const p = saveProgress(db, 1, { positionSec: 50, durationSec: 100 }, 5000);
    expect(p).toEqual({ positionSec: 50, durationSec: 100, completed: false });
    expect(getProgress(db, 1)).toEqual(p);
  });

  it('marca como concluída ao passar de 90%', () => {
    const db = setup();
    expect(saveProgress(db, 1, { positionSec: 91, durationSec: 100 }, 5000).completed).toBe(true);
  });

  it('mantém concluída mesmo se o ponto voltar', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 95, durationSec: 100 }, 5000);
    const p = saveProgress(db, 1, { positionSec: 10, durationSec: 100 }, 6000);
    expect(p.completed).toBe(true);
    expect(p.positionSec).toBe(10);
  });

  it('desmarcar à mão impede nova marcação automática', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 95, durationSec: 100 }, 5000);
    expect(saveProgress(db, 1, { positionSec: 95, durationSec: 100, completed: false }, 6000).completed).toBe(false);
    expect(saveProgress(db, 1, { positionSec: 99, durationSec: 100 }, 7000).completed).toBe(false);
  });

  it('marcar à mão volta a permitir o automático', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 10, durationSec: 100, completed: false }, 5000);
    expect(saveProgress(db, 1, { positionSec: 10, durationSec: 100, completed: true }, 6000).completed).toBe(true);
  });

  it('não conclui com duração zero', () => {
    const db = setup();
    expect(saveProgress(db, 1, { positionSec: 5, durationSec: 0 }, 5000).completed).toBe(false);
  });

  it('getProgress devolve null sem registro', () => {
    expect(getProgress(setup(), 1)).toBeNull();
  });
});

describe('saveProgress com clientUpdatedAt (vale a gravação mais recente)', () => {
  const updatedAt = (db: ReturnType<typeof setup>) =>
    (db.prepare('SELECT updated_at FROM progress WHERE lesson_id = 1').get() as { updated_at: number }).updated_at;

  it('gravação mais nova vence e usa o carimbo do aparelho', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 10, durationSec: 100, clientUpdatedAt: 1000 }, 5000);
    const p = saveProgress(db, 1, { positionSec: 30, durationSec: 100, clientUpdatedAt: 2000 }, 5000);
    expect(p).toEqual({ positionSec: 30, durationSec: 100, completed: false });
    expect(updatedAt(db)).toBe(2000);
  });

  it('gravação mais antiga é ignorada e devolve o progresso guardado', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 55, durationSec: 100, clientUpdatedAt: 9000 }, 9000);
    const p = saveProgress(db, 1, { positionSec: 5, durationSec: 100, clientUpdatedAt: 1000 }, 10_000);
    expect(p).toEqual({ positionSec: 55, durationSec: 100, completed: false });
    expect(getProgress(db, 1)).toEqual({ positionSec: 55, durationSec: 100, completed: false });
    expect(updatedAt(db)).toBe(9000);
  });

  it('gravação antiga com conclusão manual também é ignorada', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 55, durationSec: 100 }, 9000);
    const p = saveProgress(db, 1, { positionSec: 5, durationSec: 100, completed: true, clientUpdatedAt: 1000 }, 10_000);
    expect(p.completed).toBe(false);
    expect(getProgress(db, 1)?.completed).toBe(false);
  });

  it('empate grava', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 10, durationSec: 100, clientUpdatedAt: 3000 }, 5000);
    expect(saveProgress(db, 1, { positionSec: 20, durationSec: 100, clientUpdatedAt: 3000 }, 5000).positionSec).toBe(20);
    expect(getProgress(db, 1)?.positionSec).toBe(20);
  });

  it('carimbo no futuro é limitado a now + 5 min', () => {
    const db = setup();
    const now = 1_000_000;
    saveProgress(db, 1, { positionSec: 10, durationSec: 100, clientUpdatedAt: now + 86_400_000 }, now);
    expect(updatedAt(db)).toBe(now + 5 * 60_000);
    // uma gravação feita depois do limite vence a do relógio adiantado
    const p = saveProgress(db, 1, { positionSec: 40, durationSec: 100, clientUpdatedAt: now + 6 * 60_000 }, now + 6 * 60_000);
    expect(p.positionSec).toBe(40);
  });

  it('sem clientUpdatedAt mantém o comportamento atual (grava com now)', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 55, durationSec: 100, clientUpdatedAt: 9000 }, 9000);
    const p = saveProgress(db, 1, { positionSec: 5, durationSec: 100 }, 4000);
    expect(p.positionSec).toBe(5);
    expect(updatedAt(db)).toBe(4000);
  });
});
