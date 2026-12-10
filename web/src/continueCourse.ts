import type { LibraryCourseDto } from '../../shared/dto';

/** Já houve estudo: registro de última aula ou algum progresso. */
export function hasStarted(c: LibraryCourseDto): boolean {
  return c.lastStudiedAt !== null || c.percent > 0 || c.completedLessons > 0;
}

/**
 * Curso do bloco "Continuar estudando". A API já ordena (em andamento primeiro), então
 * só escolhemos: primeiro em andamento; senão o primeiro não iniciado com aula; senão nenhum.
 */
export function pickContinueCourse(courses: LibraryCourseDto[]): LibraryCourseDto | null {
  const emAndamento = courses.find((c) => !c.missing && c.lastStudiedAt !== null && c.percent < 100);
  if (emAndamento) return emAndamento;
  return courses.find((c) => !c.missing && c.lastStudiedAt === null && c.percent < 100 && c.continueLessonId !== null) ?? null;
}
