export type AttachmentKindDto = 'audio' | 'pdf' | 'arquivo';

export interface LibraryCourseDto {
  id: number;
  name: string;
  status: 'novo' | 'confirmado';
  missing: boolean;
  percent: number;
  totalLessons: number;
  completedLessons: number;
  continueLessonId: number | null;
  continueLessonTitle: string | null;
  continueGroupName: string | null;
  /** epoch ms do último progress.updated_at do curso; null se nunca estudou */
  lastStudiedAt: number | null;
}

export interface TreeAttachmentDto {
  id: number;
  name: string;
  kind: AttachmentKindDto;
  size: number;
}

export interface TreeLessonDto {
  id: number;
  title: string;
  durationSec: number | null;
  positionSec: number;
  completed: boolean;
  missing: boolean;
  warnings: string[];
}

export interface TreeGroupDto {
  id: number;
  name: string;
  kind: 'normal' | 'so_anexos';
  lessons: TreeLessonDto[];
  attachments: TreeAttachmentDto[];
  groups: TreeGroupDto[];
}

export interface CourseTreeDto {
  id: number;
  name: string;
  status: 'novo' | 'confirmado';
  missing: boolean;
  percent: number;
  totalLessons: number;
  completedLessons: number;
  warnings: string[];
  root: TreeGroupDto;
}

export interface LessonDetailDto {
  id: number;
  courseId: number;
  courseName: string;
  groupName: string;
  title: string;
  durationSec: number | null;
  missing: boolean;
  positionSec: number;
  completed: boolean;
  attachments: TreeAttachmentDto[];
  groupAttachments: TreeAttachmentDto[];
  prevId: number | null;
  nextId: number | null;
}

export interface ProgressDto {
  positionSec: number;
  durationSec: number;
  completed: boolean;
}

export interface SaveProgressBody {
  positionSec: number;
  durationSec: number;
  completed?: boolean;
  /**
   * Há quantos ms (no relógio do próprio aparelho, ≥ 0) a posição foi observada. Nunca a hora absoluta:
   * relógios de aparelhos diferentes não se comparam. Se o servidor já tiver uma gravação mais nova,
   * esta é ignorada e a resposta traz o progresso guardado (vale a mais recente).
   */
  observedAgoMs?: number;
}

export interface ScanResultDto {
  courses: number;
  newCourses: number;
  warnings: string[];
  info: string[];
}

export interface ScanStatusDto {
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
  result: ScanResultDto | null;
}
