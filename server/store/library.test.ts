import { describe, expect, it } from 'vitest';
import { buildCourse } from '../scanner/build';
import { applyScan } from './apply-scan';
import { openDb } from './db';
import { d, f, seedCourse, SEED_FINGERPRINTS } from './fixtures';
import {
  getAttachmentFile,
  getCourseTree,
  getLessonDetail,
  getLessonFile,
  getLibrary,
  orderedLessonIds,
  percentOf,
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
        continueLessonTitle: 'Introdução',
        continueGroupName: 'Módulo 01',
        lastStudiedAt: null,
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

describe('getLibrary continueLessonId', () => {
  it('última tocada concluída devolve a seguinte não concluída', () => {
    const { db } = setup();
    progress(db, 2, 1, 2000);
    progress(db, 1, 1, 1000);
    expect(getLibrary(db)[0].continueLessonId).toBe(3);
  });
  it('última tocada concluída e última da ordem devolve ela mesma', () => {
    const { db } = setup();
    const last = orderedLessonIds(db, 1).slice(-1)[0];
    progress(db, last, 1, 2000);
    expect(getLibrary(db)[0].continueLessonId).toBe(last);
  });
  it('última tocada não concluída devolve ela mesma', () => {
    const { db } = setup();
    progress(db, 2, 0, 2000, 30);
    progress(db, 1, 1, 1000);
    expect(getLibrary(db)[0].continueLessonId).toBe(2);
  });
});

describe('getLibrary continueLessonTitle / continueGroupName / lastStudiedAt', () => {
  it('sem progresso: primeira aula, e lastStudiedAt nulo', () => {
    const { db } = setup();
    const [c] = getLibrary(db);
    expect(c.continueLessonTitle).toBe('Introdução');
    expect(c.continueGroupName).toBe('Módulo 01');
    expect(c.lastStudiedAt).toBeNull();
  });
  it('com progresso: título e grupo da aula a continuar; lastStudiedAt é o maior updated_at', () => {
    const { db } = setup();
    progress(db, 1, 1, 1000);
    progress(db, 2, 0, 2000, 40);
    const [c] = getLibrary(db);
    expect(c.continueLessonId).toBe(2);
    expect(c.continueLessonTitle).toBe('Segunda aula');
    expect(c.continueGroupName).toBe('Módulo 01');
    expect(c.lastStudiedAt).toBe(2000);
  });
  it('última concluída aponta para a próxima, com título e grupo dela', () => {
    const { db } = setup();
    progress(db, 2, 1, 3000);
    progress(db, 1, 1, 1000);
    const [c] = getLibrary(db);
    expect(c.continueLessonId).toBe(3);
    expect(c.continueLessonTitle).toBe('Terceira aula');
    expect(c.continueGroupName).toBe('Módulo 02');
    expect(c.lastStudiedAt).toBe(3000);
  });
  it('lastStudiedAt ignora aula ausente', () => {
    const { db } = setup();
    progress(db, 1, 0, 1000, 5);
    progress(db, 3, 0, 9000, 5);
    db.prepare('UPDATE lesson SET missing = 1 WHERE id = 3').run();
    expect(getLibrary(db)[0].lastStudiedAt).toBe(1000);
  });
});

describe('getLibrary ordenação', () => {
  it('em andamento (recente primeiro), não iniciados (nome), concluídos (recente primeiro), ausentes (nome)', () => {
    const db = openDb(':memory:');
    const ids: Record<string, number[]> = {};
    for (const [i, name] of ['A Novo', 'B Novo', 'C Andamento Antigo', 'D Andamento Recente', 'E Concluido Antigo', 'F Concluido Recente', 'G Ausente', 'H Ausente'].entries()) {
      seedCourse(db, name);
      ids[name] = [i * 3 + 1, i * 3 + 2, i * 3 + 3];
    }
    progress(db, ids['C Andamento Antigo'][0], 0, 1000, 5);
    progress(db, ids['D Andamento Recente'][0], 0, 5000, 5);
    for (const l of ids['E Concluido Antigo']) progress(db, l, 1, 2000);
    for (const l of ids['F Concluido Recente']) progress(db, l, 1, 6000);
    for (const n of ['G Ausente', 'H Ausente']) db.prepare('UPDATE course SET missing = 1 WHERE name = ?').run(n);
    progress(db, ids['H Ausente'][0], 0, 9999, 5);
    expect(getLibrary(db).map((c) => c.name)).toEqual([
      'D Andamento Recente',
      'C Andamento Antigo',
      'A Novo',
      'B Novo',
      'F Concluido Recente',
      'E Concluido Antigo',
      'G Ausente',
      'H Ausente',
    ]);
  });
  it('desempata por nome natural quando lastStudiedAt é igual', () => {
    const db = openDb(':memory:');
    seedCourse(db, 'Curso 10');
    seedCourse(db, 'Curso 2');
    progress(db, 1, 0, 1000, 5);
    progress(db, 4, 0, 1000, 5);
    expect(getLibrary(db).map((c) => c.name)).toEqual(['Curso 2', 'Curso 10']);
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

describe('aula ausente após varredura', () => {
  const setupMissing = () => {
    const { db, courseId } = setup();
    progress(db, 3, 0, 1000, 42, 100);
    const course = buildCourse('Curso Exemplo', [
      d(
        'Módulo 01',
        f('M01V01 - Introdução.mp4', 10),
        f('M01V02 - Segunda aula.mp4', 20),
        d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
      ),
    ]);
    applyScan(db, { dirName: 'Curso Exemplo', course, fingerprints: SEED_FINGERPRINTS, now: 2000 });
    return { db, courseId };
  };

  it('getLessonDetail devolve a aula ausente com o progresso preservado', () => {
    const { db } = setupMissing();
    const lesson = getLessonDetail(db, 3);
    expect(lesson).not.toBeNull();
    expect(lesson!.missing).toBe(true);
    expect(lesson!.positionSec).toBe(42);
    expect(lesson!.completed).toBe(false);
  });

  it('getCourseTree mostra a aula ausente na raiz com missing: true', () => {
    const { db, courseId } = setupMissing();
    const tree = getCourseTree(db, courseId)!;
    const l = tree.root.lessons.find((x) => x.id === 3);
    expect(l).toBeDefined();
    expect(l!.missing).toBe(true);
  });

  it('getLibrary não conta a aula ausente', () => {
    const { db } = setupMissing();
    expect(getLibrary(db)[0].totalLessons).toBe(2);
  });
});

describe('percentOf', () => {
  it('arredonda para baixo: 199 de 200 é 99%', () => {
    expect(percentOf(199, 200)).toBe(99);
    expect(percentOf(200, 200)).toBe(100);
    expect(percentOf(0, 0)).toBe(0);
  });
});
