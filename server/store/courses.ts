import type { Db } from './db';
import { parseOverrides } from '../scanner/overrides';
import type { CourseOverrides } from '../scanner/types';

export function findCourseByDir(db: Db, dirName: string): { id: number } | undefined {
  return db.prepare('SELECT id FROM course WHERE dir_name = ?').get(dirName) as { id: number } | undefined;
}

export function getOverrides(db: Db, dirName: string): CourseOverrides {
  const row = db
    .prepare('SELECT o.rules_json AS rules FROM course_override o JOIN course c ON c.id = o.course_id WHERE c.dir_name = ?')
    .get(dirName) as { rules: string } | undefined;
  return row ? parseOverrides(JSON.parse(row.rules)) : {};
}

export function setOverrides(db: Db, courseId: number, rules: CourseOverrides): void {
  db.prepare(
    'INSERT INTO course_override (course_id, rules_json) VALUES (?, ?) ON CONFLICT(course_id) DO UPDATE SET rules_json = excluded.rules_json',
  ).run(courseId, JSON.stringify(rules));
}

/** Caminho relativo → tamanho e impressão digital já conhecidos (aulas e anexos). */
export function knownFiles(db: Db, dirName: string): Map<string, { size: number; fingerprint: string }> {
  const course = findCourseByDir(db, dirName);
  const out = new Map<string, { size: number; fingerprint: string }>();
  if (!course) return out;
  const rows = db
    .prepare(
      `SELECT path, size, fingerprint FROM lesson WHERE course_id = ?
       UNION ALL
       SELECT path, size, fingerprint FROM attachment WHERE course_id = ?`,
    )
    .all(course.id, course.id) as { path: string; size: number; fingerprint: string }[];
  for (const r of rows) out.set(r.path, { size: r.size, fingerprint: r.fingerprint });
  return out;
}

export function markCoursesMissing(db: Db, presentDirNames: string[]): void {
  if (presentDirNames.length === 0) {
    db.prepare('UPDATE course SET missing = 1').run();
    return;
  }
  const marks = presentDirNames.map(() => '?').join(',');
  db.prepare(`UPDATE course SET missing = 1 WHERE dir_name NOT IN (${marks})`).run(...presentDirNames);
}

export function confirmCourse(db: Db, courseId: number): boolean {
  return Number(db.prepare("UPDATE course SET status = 'confirmado' WHERE id = ?").run(courseId).changes) > 0;
}

export function setLessonProbe(
  db: Db,
  lessonId: number,
  durationSec: number | null,
  bitrate: number | null,
  warnings: string[],
): void {
  db.prepare('UPDATE lesson SET duration_sec = ?, bitrate = ?, warnings_json = ? WHERE id = ?').run(
    durationSec,
    bitrate,
    JSON.stringify(warnings),
    lessonId,
  );
}

export function lessonWarningCounts(db: Db, courseId: number): { indexAtEnd: number; noDuration: number } {
  const r = db
    .prepare(
      `SELECT
         SUM(CASE WHEN warnings_json LIKE '%indice_no_fim%' THEN 1 ELSE 0 END) AS indexAtEnd,
         SUM(CASE WHEN duration_sec IS NULL THEN 1 ELSE 0 END) AS noDuration
       FROM lesson WHERE course_id = ? AND missing = 0`,
    )
    .get(courseId) as { indexAtEnd: number | null; noDuration: number | null };
  return { indexAtEnd: r.indexAtEnd ?? 0, noDuration: r.noDuration ?? 0 };
}

/** Bitrate médio e máximo (kbps) das aulas já medidas, ou null se nenhuma foi medida. */
export function bitrateStats(db: Db, courseId: number): { avgKbps: number; maxKbps: number } | null {
  const r = db
    .prepare('SELECT AVG(bitrate) AS avg, MAX(bitrate) AS max FROM lesson WHERE course_id = ? AND missing = 0 AND bitrate IS NOT NULL')
    .get(courseId) as { avg: number | null; max: number | null };
  if (r.avg === null || r.max === null) return null;
  return { avgKbps: Math.round(r.avg / 1000), maxKbps: Math.round(r.max / 1000) };
}
