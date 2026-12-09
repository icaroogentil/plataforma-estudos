import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import {
  confirmCourse,
  findCourseByDir,
  getOverrides,
  knownFiles,
  markCoursesMissing,
  setOverrides,
} from './courses';

const insertCourse = (db: ReturnType<typeof openDb>, dir: string) =>
  Number(db.prepare("INSERT INTO course (dir_name, name) VALUES (?, ?)").run(dir, dir).lastInsertRowid);

describe('openDb', () => {
  it('cria o esquema', () => {
    const db = openDb(':memory:');
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    const names = tables.map((t) => t.name);
    for (const t of ['course', 'course_override', 'grp', 'lesson', 'attachment', 'progress']) {
      expect(names).toContain(t);
    }
  });
});

describe('ajustes por curso', () => {
  it('grava e lê, e devolve {} quando não há ajustes', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'Curso A');
    expect(getOverrides(db, 'Curso A')).toEqual({});
    setOverrides(db, id, { ignore: ['x'], codePattern: '^\\d+' });
    expect(getOverrides(db, 'Curso A')).toEqual({ ignore: ['x'], codePattern: '^\\d+' });
    setOverrides(db, id, { forceGroup: ['y'] });
    expect(getOverrides(db, 'Curso A')).toEqual({ forceGroup: ['y'] });
  });
});

describe('curso', () => {
  it('findCourseByDir encontra ou devolve undefined', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'Curso A');
    expect(findCourseByDir(db, 'Curso A')).toEqual({ id });
    expect(findCourseByDir(db, 'Outro')).toBeUndefined();
  });

  it('markCoursesMissing marca os que não estão na lista', () => {
    const db = openDb(':memory:');
    insertCourse(db, 'A');
    insertCourse(db, 'B');
    markCoursesMissing(db, ['A']);
    const rows = db.prepare('SELECT dir_name, missing FROM course ORDER BY dir_name').all();
    expect(rows).toEqual([
      { dir_name: 'A', missing: 0 },
      { dir_name: 'B', missing: 1 },
    ]);
    markCoursesMissing(db, []);
    expect(db.prepare('SELECT COUNT(*) AS n FROM course WHERE missing = 1').get()).toEqual({ n: 2 });
  });

  it('confirmCourse troca o status e informa se achou o curso', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'A');
    expect(confirmCourse(db, id)).toBe(true);
    expect(db.prepare('SELECT status FROM course WHERE id = ?').get(id)).toEqual({ status: 'confirmado' });
    expect(confirmCourse(db, 999)).toBe(false);
  });

  it('knownFiles é vazio para curso desconhecido', () => {
    const db = openDb(':memory:');
    expect(knownFiles(db, 'Nada').size).toBe(0);
  });
});
