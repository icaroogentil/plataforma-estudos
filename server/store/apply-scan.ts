import { reconcile, type KnownItem } from '../identity/reconcile';
import { flattenCourse } from '../scanner/flatten';
import type { ScannedCourse } from '../scanner/types';
import { withTransaction, type Db } from './db';

export interface ApplyInput {
  dirName: string;
  course: ScannedCourse;
  /** Caminho relativo → impressão digital de cada aula e anexo. */
  fingerprints: Map<string, string>;
  now: number;
}

export interface ApplyResult {
  courseId: number;
  isNew: boolean;
  lessonsToProbe: { id: number; relPath: string; size: number }[];
}

export function applyScan(db: Db, input: ApplyInput): ApplyResult {
  return withTransaction(db, (): ApplyResult => {
    const { dirName, course, fingerprints, now } = input;
    const flat = flattenCourse(course);
    const fp = (p: string): string => fingerprints.get(p) ?? '';

    // 1. curso
    const warningsJson = JSON.stringify([...course.warnings, ...course.notes]);
    const existing = db.prepare('SELECT id FROM course WHERE dir_name = ?').get(dirName) as { id: number } | undefined;
    let courseId: number;
    let isNew = false;
    if (existing) {
      courseId = existing.id;
      db.prepare('UPDATE course SET name = ?, last_scanned_at = ?, missing = 0, warnings_json = ? WHERE id = ?').run(
        course.name,
        now,
        warningsJson,
        courseId,
      );
    } else {
      isNew = true;
      courseId = Number(
        db
          .prepare("INSERT INTO course (dir_name, name, status, last_scanned_at, warnings_json) VALUES (?, ?, 'novo', ?, ?)")
          .run(dirName, course.name, now, warningsJson).lastInsertRowid,
      );
    }

    // 2. grupos são recriados a cada varredura (nada referencia o id deles de fora)
    db.prepare('DELETE FROM grp WHERE course_id = ?').run(courseId);
    const groupId = new Map<string, number>();
    const insGroup = db.prepare('INSERT INTO grp (course_id, parent_id, path, name, sort_key, kind) VALUES (?, ?, ?, ?, ?, ?)');
    for (const g of flat.groups) {
      const parent = g.parentPath === null ? null : (groupId.get(g.parentPath) ?? null);
      const id = Number(
        insGroup.run(courseId, parent, g.path, g.name, g.sortKey, g.onlyAttachments ? 'so_anexos' : 'normal').lastInsertRowid,
      );
      groupId.set(g.path, id);
    }

    // 3. aulas
    const knownLessons = db
      .prepare('SELECT id, path, fingerprint FROM lesson WHERE course_id = ?')
      .all(courseId) as unknown as KnownItem[];
    const recL = reconcile(
      knownLessons,
      flat.lessons.map((l) => ({ path: l.path, fingerprint: fp(l.path) })),
    );
    const updLesson = db.prepare(
      `UPDATE lesson SET group_id = ?, path = ?, title = ?, sort_key = ?, size = ?, missing = 0,
         duration_sec = CASE WHEN fingerprint = ? THEN duration_sec ELSE NULL END,
         bitrate = CASE WHEN fingerprint = ? THEN bitrate ELSE NULL END,
         warnings_json = CASE WHEN fingerprint = ? THEN warnings_json ELSE '[]' END,
         fingerprint = ?
       WHERE id = ?`,
    );
    const insLesson = db.prepare(
      'INSERT INTO lesson (course_id, group_id, path, title, sort_key, size, fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const lessonIdByPath = new Map<string, number>();
    for (const l of flat.lessons) {
      const gid = groupId.get(l.groupPath) as number;
      const f = fp(l.path);
      const existingId = recL.idByPath.get(l.path);
      if (existingId != null) {
        updLesson.run(gid, l.path, l.title, l.sortKey, l.size, f, f, f, f, existingId);
        lessonIdByPath.set(l.path, existingId);
      } else {
        const id = Number(insLesson.run(courseId, gid, l.path, l.title, l.sortKey, l.size, f).lastInsertRowid);
        lessonIdByPath.set(l.path, id);
      }
    }
    // ausentes: reapontam para o grupo raiz (os grupos antigos foram apagados)
    const rootGroupId = groupId.get('') as number;
    for (const id of recL.missingIds)
      db.prepare('UPDATE lesson SET missing = 1, group_id = ? WHERE id = ?').run(rootGroupId, id);

    // 4. anexos
    const knownAtt = db
      .prepare('SELECT id, path, fingerprint FROM attachment WHERE course_id = ?')
      .all(courseId) as unknown as KnownItem[];
    const recA = reconcile(
      knownAtt,
      flat.attachments.map((a) => ({ path: a.path, fingerprint: fp(a.path) })),
    );
    const updAtt = db.prepare(
      'UPDATE attachment SET lesson_id = ?, group_id = ?, path = ?, name = ?, size = ?, fingerprint = ?, kind = ?, sort_key = ?, missing = 0 WHERE id = ?',
    );
    const insAtt = db.prepare(
      'INSERT INTO attachment (course_id, lesson_id, group_id, path, name, size, fingerprint, kind, sort_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const a of flat.attachments) {
      const gid = groupId.get(a.groupPath) as number;
      const lid = a.lessonPath === null ? null : (lessonIdByPath.get(a.lessonPath) ?? null);
      const f = fp(a.path);
      const existingId = recA.idByPath.get(a.path);
      if (existingId != null) updAtt.run(lid, gid, a.path, a.name, a.size, f, a.kind, a.sortKey, existingId);
      else insAtt.run(courseId, lid, gid, a.path, a.name, a.size, f, a.kind, a.sortKey);
    }
    for (const id of recA.missingIds)
      db.prepare('UPDATE attachment SET missing = 1, group_id = ? WHERE id = ?').run(rootGroupId, id);

    // 5. o que ainda precisa de sondagem (ffprobe)
    const lessonsToProbe = db
      .prepare('SELECT id, path AS relPath, size FROM lesson WHERE course_id = ? AND missing = 0 AND duration_sec IS NULL ORDER BY id')
      .all(courseId) as { id: number; relPath: string; size: number }[];

    return { courseId, isNew, lessonsToProbe };
  });
}
