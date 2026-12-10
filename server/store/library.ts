import type {
  AttachmentKindDto,
  CourseTreeDto,
  LessonDetailDto,
  LibraryCourseDto,
  TreeAttachmentDto,
  TreeGroupDto,
  TreeLessonDto,
} from '../../shared/dto';
import { compareNatural } from '../scanner/natural';
import type { Db } from './db';

export const percentOf = (done: number, total: number): number => (total === 0 ? 0 : Math.floor((done * 100) / total));
const bySort = <T extends { sortKey: number }>(a: T, b: T): number => a.sortKey - b.sortKey;

/** Aulas disponíveis na ordem de estudo: aulas do grupo, depois os subgrupos. */
export function orderedLessonIds(db: Db, courseId: number): number[] {
  const groups = db
    .prepare('SELECT id, parent_id AS parentId, sort_key AS sortKey FROM grp WHERE course_id = ?')
    .all(courseId) as { id: number; parentId: number | null; sortKey: number }[];
  const lessons = db
    .prepare('SELECT id, group_id AS groupId, sort_key AS sortKey FROM lesson WHERE course_id = ? AND missing = 0')
    .all(courseId) as { id: number; groupId: number; sortKey: number }[];

  const childrenOf = new Map<number | null, typeof groups>();
  for (const g of groups) {
    const list = childrenOf.get(g.parentId) ?? [];
    list.push(g);
    childrenOf.set(g.parentId, list);
  }
  const lessonsOf = new Map<number, typeof lessons>();
  for (const l of lessons) {
    const list = lessonsOf.get(l.groupId) ?? [];
    list.push(l);
    lessonsOf.set(l.groupId, list);
  }

  const out: number[] = [];
  const visit = (gid: number): void => {
    for (const l of [...(lessonsOf.get(gid) ?? [])].sort(bySort)) out.push(l.id);
    for (const c of [...(childrenOf.get(gid) ?? [])].sort(bySort)) visit(c.id);
  };
  for (const root of [...(childrenOf.get(null) ?? [])].sort(bySort)) visit(root.id);
  return out;
}

export function getLibrary(db: Db): LibraryCourseDto[] {
  const courses = db.prepare('SELECT id, name, status, missing FROM course').all() as {
    id: number;
    name: string;
    status: 'novo' | 'confirmado';
    missing: number;
  }[];
  const stats = db.prepare(
    `SELECT COUNT(*) AS total, COALESCE(SUM(p.completed), 0) AS done
     FROM lesson l LEFT JOIN progress p ON p.lesson_id = l.id
     WHERE l.course_id = ? AND l.missing = 0`,
  );
  const last = db.prepare(
    `SELECT l.id FROM progress p JOIN lesson l ON l.id = p.lesson_id
     WHERE l.course_id = ? AND l.missing = 0
     ORDER BY p.updated_at DESC, l.id DESC LIMIT 1`,
  );
  const isDone = db.prepare('SELECT completed FROM progress WHERE lesson_id = ?');
  const continueFor = (courseId: number, lastId: number | undefined): number | null => {
    const order = orderedLessonIds(db, courseId);
    if (lastId === undefined) return order[0] ?? null;
    const completed = (id: number): boolean => (isDone.get(id) as { completed: number } | undefined)?.completed === 1;
    if (!completed(lastId)) return lastId;
    const idx = order.indexOf(lastId);
    const next = order.slice(idx + 1).find((id) => !completed(id));
    return next ?? lastId;
  };
  const lastAt = db.prepare(
    `SELECT MAX(p.updated_at) AS at FROM progress p JOIN lesson l ON l.id = p.lesson_id
     WHERE l.course_id = ? AND l.missing = 0`,
  );
  const lessonInfo = db.prepare(
    'SELECT l.title AS title, g.name AS groupName FROM lesson l JOIN grp g ON g.id = l.group_id WHERE l.id = ?',
  );
  const items = courses.map((c) => {
    const s = stats.get(c.id) as { total: number; done: number };
    const lastRow = last.get(c.id) as { id: number } | undefined;
    const continueLessonId = continueFor(c.id, lastRow?.id);
    const info =
      continueLessonId === null ? undefined : (lessonInfo.get(continueLessonId) as { title: string; groupName: string } | undefined);
    const dto: LibraryCourseDto = {
      id: c.id,
      name: c.name,
      status: c.status,
      missing: c.missing === 1,
      percent: percentOf(s.done, s.total),
      totalLessons: s.total,
      completedLessons: s.done,
      continueLessonId,
      continueLessonTitle: info?.title ?? null,
      continueGroupName: info?.groupName ?? null,
      lastStudiedAt: (lastAt.get(c.id) as { at: number | null }).at,
    };
    return dto;
  });
  // 0 em andamento, 1 não iniciado, 2 concluído, 3 pasta ausente
  const rank = (c: LibraryCourseDto): number => {
    if (c.missing) return 3;
    if (c.lastStudiedAt === null) return 1;
    return c.totalLessons > 0 && c.completedLessons === c.totalLessons ? 2 : 0;
  };
  return items.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0 || ra === 2) {
      const diff = (b.lastStudiedAt ?? 0) - (a.lastStudiedAt ?? 0);
      if (diff !== 0) return diff;
    }
    return compareNatural(a.name, b.name);
  });
}

interface AttachmentRow {
  id: number;
  groupId: number;
  name: string;
  kind: AttachmentKindDto;
  size: number;
}

export function getCourseTree(db: Db, courseId: number): CourseTreeDto | null {
  const c = db
    .prepare('SELECT id, name, status, missing, warnings_json AS warnings FROM course WHERE id = ?')
    .get(courseId) as { id: number; name: string; status: 'novo' | 'confirmado'; missing: number; warnings: string } | undefined;
  if (!c) return null;

  const groups = db
    .prepare('SELECT id, parent_id AS parentId, name, kind, sort_key AS sortKey FROM grp WHERE course_id = ?')
    .all(courseId) as { id: number; parentId: number | null; name: string; kind: 'normal' | 'so_anexos'; sortKey: number }[];
  const lessons = db
    .prepare(
      `SELECT l.id, l.group_id AS groupId, l.title, l.sort_key AS sortKey, l.duration_sec AS durationSec,
              l.missing, l.warnings_json AS warnings,
              COALESCE(p.position_sec, 0) AS positionSec, COALESCE(p.completed, 0) AS completed
       FROM lesson l LEFT JOIN progress p ON p.lesson_id = l.id WHERE l.course_id = ?`,
    )
    .all(courseId) as {
    id: number;
    groupId: number;
    title: string;
    sortKey: number;
    durationSec: number | null;
    missing: number;
    warnings: string;
    positionSec: number;
    completed: number;
  }[];
  const atts = db
    .prepare(
      `SELECT id, group_id AS groupId, name, kind, size FROM attachment
       WHERE course_id = ? AND lesson_id IS NULL AND missing = 0 ORDER BY sort_key`,
    )
    .all(courseId) as unknown as AttachmentRow[];

  const nodes = new Map<number, TreeGroupDto>();
  for (const g of groups) {
    nodes.set(g.id, { id: g.id, name: g.name, kind: g.kind, lessons: [], attachments: [], groups: [] });
  }
  for (const l of [...lessons].sort(bySort)) {
    const lesson: TreeLessonDto = {
      id: l.id,
      title: l.title,
      durationSec: l.durationSec,
      positionSec: l.positionSec,
      completed: l.completed === 1,
      missing: l.missing === 1,
      warnings: JSON.parse(l.warnings) as string[],
    };
    nodes.get(l.groupId)?.lessons.push(lesson);
  }
  for (const a of atts) {
    nodes.get(a.groupId)?.attachments.push({ id: a.id, name: a.name, kind: a.kind, size: a.size });
  }
  let root: TreeGroupDto | undefined;
  for (const g of [...groups].sort(bySort)) {
    const node = nodes.get(g.id) as TreeGroupDto;
    if (g.parentId === null) root = node;
    else nodes.get(g.parentId)?.groups.push(node);
  }

  const available = lessons.filter((l) => l.missing === 0);
  const done = available.filter((l) => l.completed === 1).length;
  return {
    id: c.id,
    name: c.name,
    status: c.status,
    missing: c.missing === 1,
    percent: percentOf(done, available.length),
    totalLessons: available.length,
    completedLessons: done,
    warnings: JSON.parse(c.warnings) as string[],
    root: root ?? { id: 0, name: c.name, kind: 'normal', lessons: [], attachments: [], groups: [] },
  };
}

export function getLessonDetail(db: Db, id: number): LessonDetailDto | null {
  const row = db
    .prepare(
      `SELECT l.id, l.course_id AS courseId, l.group_id AS groupId, l.title, l.duration_sec AS durationSec, l.missing,
              c.name AS courseName, g.name AS groupName,
              COALESCE(p.position_sec, 0) AS positionSec, COALESCE(p.completed, 0) AS completed
       FROM lesson l
       JOIN course c ON c.id = l.course_id
       JOIN grp g ON g.id = l.group_id
       LEFT JOIN progress p ON p.lesson_id = l.id
       WHERE l.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        courseId: number;
        groupId: number;
        title: string;
        durationSec: number | null;
        missing: number;
        courseName: string;
        groupName: string;
        positionSec: number;
        completed: number;
      }
    | undefined;
  if (!row) return null;

  const toDto = (a: AttachmentRow): TreeAttachmentDto => ({ id: a.id, name: a.name, kind: a.kind, size: a.size });
  const attachments = db
    .prepare('SELECT id, group_id AS groupId, name, kind, size FROM attachment WHERE lesson_id = ? AND missing = 0 ORDER BY sort_key')
    .all(id) as unknown as AttachmentRow[];
  const groupAttachments = db
    .prepare(
      'SELECT id, group_id AS groupId, name, kind, size FROM attachment WHERE group_id = ? AND lesson_id IS NULL AND missing = 0 ORDER BY sort_key',
    )
    .all(row.groupId) as unknown as AttachmentRow[];

  const order = orderedLessonIds(db, row.courseId);
  const idx = order.indexOf(id);
  return {
    id: row.id,
    courseId: row.courseId,
    courseName: row.courseName,
    groupName: row.groupName,
    title: row.title,
    durationSec: row.durationSec,
    missing: row.missing === 1,
    positionSec: row.positionSec,
    completed: row.completed === 1,
    attachments: attachments.map(toDto),
    groupAttachments: groupAttachments.map(toDto),
    prevId: idx > 0 ? order[idx - 1] : null,
    nextId: idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null,
  };
}

export function getLessonFile(db: Db, id: number): { dirName: string; relPath: string } | null {
  const row = db
    .prepare('SELECT c.dir_name AS dirName, l.path AS relPath FROM lesson l JOIN course c ON c.id = l.course_id WHERE l.id = ?')
    .get(id) as { dirName: string; relPath: string } | undefined;
  return row ?? null;
}

export function getAttachmentFile(
  db: Db,
  id: number,
): { dirName: string; relPath: string; name: string; kind: AttachmentKindDto } | null {
  const row = db
    .prepare(
      'SELECT c.dir_name AS dirName, a.path AS relPath, a.name AS name, a.kind AS kind FROM attachment a JOIN course c ON c.id = a.course_id WHERE a.id = ?',
    )
    .get(id) as { dirName: string; relPath: string; name: string; kind: AttachmentKindDto } | undefined;
  return row ?? null;
}
