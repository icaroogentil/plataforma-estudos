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
