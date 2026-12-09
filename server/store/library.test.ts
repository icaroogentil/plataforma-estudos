import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import { seedCourse } from './fixtures';
import {
  getAttachmentFile,
  getCourseTree,
  getLessonDetail,
  getLessonFile,
  getLibrary,
  orderedLessonIds,
} from './library';

const setup = () => {
  const db = openDb(':memory:');
  const { courseId } = seedCourse(db);
  return { db, courseId };
};
const progress = (db: ReturnType<typeof openDb>, lessonId: number, completed: number, updatedAt: number, pos = 0, dur = 100) =>
  db
    .prepare('INSERT INTO progress (lesson_id, position_sec, duration_sec, completed, auto_suppressed, updated_at) VALUES (?, ?, ?, ?, 0, ?)')
    .run(lessonId, pos, dur, completed, updatedAt);

describe('getLibrary', () => {
  it('mostra % e a aula para continuar', () => {
    const { db, courseId } = setup();
    expect(getLibrary(db)).toEqual([
      {
        id: courseId,
        name: 'Curso Exemplo',
        status: 'novo',
        missing: false,
        percent: 0,
        totalLessons: 3,
        completedLessons: 0,
        continueLessonId: 1,
      },
    ]);
    progress(db, 1, 1, 1000);
    progress(db, 2, 0, 2000, 40);
    const [c] = getLibrary(db);
    expect(c.percent).toBe(33);
    expect(c.completedLessons).toBe(1);
    expect(c.continueLessonId).toBe(2);
  });

  it('não conta aulas ausentes no total', () => {
    const { db } = setup();
    db.prepare('UPDATE lesson SET missing = 1 WHERE id = 3').run();
    progress(db, 1, 1, 1000);
    const [c] = getLibrary(db);
    expect(c.totalLessons).toBe(2);
    expect(c.percent).toBe(50);
  });
});

describe('orderedLessonIds', () => {
  it('percorre aulas do grupo e depois subgrupos, em ordem', () => {
    const { db, courseId } = setup();
    expect(orderedLessonIds(db, courseId)).toEqual([1, 2, 3]);
  });
});

describe('getCourseTree', () => {
  it('devolve a árvore com progresso e anexos do grupo', () => {
    const { db, courseId } = setup();
    progress(db, 2, 0, 1000, 30);
    const tree = getCourseTree(db, courseId)!;
    expect(tree.name).toBe('Curso Exemplo');
    expect(tree.root.groups.map((g) => g.name)).toEqual(['Módulo 01', 'Módulo 02']);
    const m1 = tree.root.groups[0];
    expect(m1.lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect(m1.lessons[1].positionSec).toBe(30);
    expect(m1.attachments.map((a) => a.name)).toEqual(['Pacote.apkg']);
    expect(getCourseTree(db, 999)).toBeNull();
  });
});

describe('getLessonDetail', () => {
  it('traz anexos da aula, do grupo e vizinhas', () => {
    const { db } = setup();
    const lesson = getLessonDetail(db, 2)!;
    expect(lesson.title).toBe('Segunda aula');
    expect(lesson.courseName).toBe('Curso Exemplo');
    expect(lesson.groupName).toBe('Módulo 01');
    expect(lesson.attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    expect(lesson.groupAttachments.map((a) => a.name)).toEqual(['Pacote.apkg']);
    expect(lesson.prevId).toBe(1);
    expect(lesson.nextId).toBe(3);
    expect(getLessonDetail(db, 3)!.nextId).toBeNull();
    expect(getLessonDetail(db, 1)!.prevId).toBeNull();
    expect(getLessonDetail(db, 999)).toBeNull();
  });

  it('pula aulas ausentes na navegação', () => {
    const { db } = setup();
    db.prepare('UPDATE lesson SET missing = 1 WHERE id = 2').run();
    expect(getLessonDetail(db, 1)!.nextId).toBe(3);
  });
});

describe('arquivos', () => {
  it('resolve aula e anexo para curso + caminho relativo', () => {
    const { db } = setup();
    expect(getLessonFile(db, 1)).toEqual({ dirName: 'Curso Exemplo', relPath: 'Módulo 01/M01V01 - Introdução.mp4' });
    expect(getLessonFile(db, 999)).toBeNull();
    const att = getAttachmentFile(db, 1)!;
    expect(att.dirName).toBe('Curso Exemplo');
    expect(att.relPath.startsWith('Módulo 01/Materiais do Módulo 01/')).toBe(true);
    expect(getAttachmentFile(db, 999)).toBeNull();
  });
});
