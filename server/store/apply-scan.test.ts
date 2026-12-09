import { describe, expect, it } from 'vitest';
import { buildCourse } from '../scanner/build';
import { applyScan } from './apply-scan';
import { bitrateStats, lessonWarningCounts, setLessonProbe } from './courses';
import { openDb } from './db';
import { d, f, seedCourse, SEED_FINGERPRINTS } from './fixtures';

const count = (db: ReturnType<typeof openDb>, sql: string) => (db.prepare(sql).get() as { n: number }).n;

describe('applyScan', () => {
  it('cria curso novo com grupos, aulas e anexos', () => {
    const db = openDb(':memory:');
    const r = seedCourse(db);
    expect(r.isNew).toBe(true);
    expect(r.lessonsToProbe.map((l) => l.id)).toEqual([1, 2, 3]);
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
    expect(count(db, 'SELECT COUNT(*) AS n FROM grp')).toBe(3);
    expect(count(db, 'SELECT COUNT(*) AS n FROM attachment WHERE lesson_id IS NOT NULL')).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM attachment WHERE lesson_id IS NULL')).toBe(1);
    expect(db.prepare('SELECT status FROM course').get()).toEqual({ status: 'novo' });
  });

  it('mantém o id e o progresso quando uma aula é renomeada', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    db.prepare('INSERT INTO progress (lesson_id, position_sec, duration_sec, completed, auto_suppressed, updated_at) VALUES (1, 50, 100, 1, 0, 1)').run();

    const renamed = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - Aula de abertura.mp4', 10), f('M01V02 - Segunda aula.mp4', 20)),
      d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
    ]);
    const fps = new Map(SEED_FINGERPRINTS);
    fps.delete('Módulo 01/M01V01 - Introdução.mp4');
    fps.set('Módulo 01/M01V01 - Aula de abertura.mp4', 'fp1');

    const r = applyScan(db, { dirName: 'Curso Exemplo', course: renamed, fingerprints: fps, now: 2000 });
    expect(r.isNew).toBe(false);
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
    expect(db.prepare('SELECT title, path, missing FROM lesson WHERE id = 1').get()).toEqual({
      title: 'Aula de abertura',
      path: 'Módulo 01/M01V01 - Aula de abertura.mp4',
      missing: 0,
    });
    expect(db.prepare('SELECT completed FROM progress WHERE lesson_id = 1').get()).toEqual({ completed: 1 });
  });

  it('marca como ausente o que sumiu e restaura quando volta', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    const without = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - Introdução.mp4', 10), f('M01V02 - Segunda aula.mp4', 20)),
    ]);
    applyScan(db, { dirName: 'Curso Exemplo', course: without, fingerprints: SEED_FINGERPRINTS, now: 2000 });
    expect(db.prepare('SELECT missing FROM lesson WHERE id = 3').get()).toEqual({ missing: 1 });

    seedCourse(db);
    expect(db.prepare('SELECT missing FROM lesson WHERE id = 3').get()).toEqual({ missing: 0 });
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
  });

  it('só pede nova sondagem quando o conteúdo mudou', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    setLessonProbe(db, 1, 100, 800_000, []);
    setLessonProbe(db, 2, 200, 900_000, ['indice_no_fim']);
    setLessonProbe(db, 3, 300, 1_000_000, []);

    const again = seedCourse(db);
    expect(again.lessonsToProbe).toEqual([]);

    const changed = new Map(SEED_FINGERPRINTS);
    changed.set('Módulo 01/M01V01 - Introdução.mp4', 'fp1-novo');
    const course = buildCourse('Curso Exemplo', [
      d(
        'Módulo 01',
        f('M01V01 - Introdução.mp4', 11),
        f('M01V02 - Segunda aula.mp4', 20),
        d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
      ),
      d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
    ]);
    const r = applyScan(db, { dirName: 'Curso Exemplo', course, fingerprints: changed, now: 3000 });
    expect(r.lessonsToProbe.map((l) => l.id)).toEqual([1]);
  });

  it('conta avisos e estatísticas de bitrate', () => {
    const db = openDb(':memory:');
    const { courseId } = seedCourse(db);
    setLessonProbe(db, 1, 100, 800_000, []);
    setLessonProbe(db, 2, 200, 1_200_000, ['indice_no_fim']);
    expect(lessonWarningCounts(db, courseId)).toEqual({ indexAtEnd: 1, noDuration: 1 });
    expect(bitrateStats(db, courseId)).toEqual({ avgKbps: 1000, maxKbps: 1200 });
  });

  describe('aulas e anexos ausentes', () => {
    const withoutLesson3 = (extra: ReturnType<typeof d>[] = []) =>
      buildCourse('Curso Exemplo', [
        d(
          'Módulo 01',
          f('M01V01 - Introdução.mp4', 10),
          f('M01V02 - Segunda aula.mp4', 20),
          d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
        ),
        ...extra,
      ]);

    it('não deixa aula nem anexo apontando para grupo inexistente', () => {
      const db = openDb(':memory:');
      const { courseId } = seedCourse(db);
      // anexo ausente também: tira o Pacote.apkg
      const course = buildCourse('Curso Exemplo', [
        d('Módulo 01', f('M01V01 - Introdução.mp4', 10), f('M01V02 - Segunda aula.mp4', 20)),
      ]);
      applyScan(db, { dirName: 'Curso Exemplo', course, fingerprints: SEED_FINGERPRINTS, now: 2000 });
      expect(db.prepare('SELECT missing FROM lesson WHERE id = 3').get()).toEqual({ missing: 1 });
      expect(count(db, 'SELECT COUNT(*) AS n FROM attachment WHERE missing = 1')).toBe(2);
      expect(
        count(db, `SELECT COUNT(*) AS n FROM lesson WHERE course_id = ${courseId} AND group_id NOT IN (SELECT id FROM grp)`),
      ).toBe(0);
      expect(
        count(db, `SELECT COUNT(*) AS n FROM attachment WHERE course_id = ${courseId} AND group_id NOT IN (SELECT id FROM grp)`),
      ).toBe(0);
    });

    it('não coloca a aula ausente dentro de um grupo novo', () => {
      const db = openDb(':memory:');
      seedCourse(db);
      const course = withoutLesson3([d('Módulo 99', f('M99V01 - Nova aula.mp4', 40))]);
      const fps = new Map(SEED_FINGERPRINTS);
      fps.set('Módulo 99/M99V01 - Nova aula.mp4', 'fp99');
      applyScan(db, { dirName: 'Curso Exemplo', course, fingerprints: fps, now: 2000 });
      const row = db
        .prepare('SELECT g.path AS path FROM lesson l JOIN grp g ON g.id = l.group_id WHERE l.id = 3')
        .get() as { path: string } | undefined;
      expect(row).toEqual({ path: '' });
    });
  });
});
