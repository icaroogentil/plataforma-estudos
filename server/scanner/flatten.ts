import type { AttachmentKind } from './classify';
import type { ScannedCourse, ScannedGroup } from './types';

export interface FlatGroup {
  path: string;
  parentPath: string | null;
  name: string;
  sortKey: number;
  onlyAttachments: boolean;
}
export interface FlatLesson {
  path: string;
  groupPath: string;
  title: string;
  size: number;
  sortKey: number;
}
export interface FlatAttachment {
  path: string;
  groupPath: string;
  lessonPath: string | null;
  name: string;
  size: number;
  kind: AttachmentKind;
  sortKey: number;
}
export interface FlatCourse {
  groups: FlatGroup[];
  lessons: FlatLesson[];
  attachments: FlatAttachment[];
}

export function flattenCourse(course: ScannedCourse): FlatCourse {
  const out: FlatCourse = { groups: [], lessons: [], attachments: [] };
  const visit = (g: ScannedGroup, parentPath: string | null, sortKey: number): void => {
    out.groups.push({ path: g.relPath, parentPath, name: g.name, sortKey, onlyAttachments: g.onlyAttachments });
    g.lessons.forEach((l, i) => {
      out.lessons.push({ path: l.relPath, groupPath: g.relPath, title: l.title, size: l.size, sortKey: i });
      l.attachments.forEach((a, j) =>
        out.attachments.push({
          path: a.relPath,
          groupPath: g.relPath,
          lessonPath: l.relPath,
          name: a.name,
          size: a.size,
          kind: a.kind,
          sortKey: j,
        }),
      );
    });
    g.attachments.forEach((a, j) =>
      out.attachments.push({
        path: a.relPath,
        groupPath: g.relPath,
        lessonPath: null,
        name: a.name,
        size: a.size,
        kind: a.kind,
        sortKey: j,
      }),
    );
    g.groups.forEach((child, i) => visit(child, g.relPath, i));
  };
  visit(course.root, null, 0);
  return out;
}
