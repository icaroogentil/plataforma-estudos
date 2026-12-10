import { describe, expect, it } from 'vitest';
import type { LibraryCourseDto } from '../../shared/dto';
import { pickContinueCourse } from './continueCourse';

const c = (o: Partial<LibraryCourseDto> & { id: number }): LibraryCourseDto => ({
  name: `Curso ${o.id}`, status: 'confirmado', missing: false, percent: 0, totalLessons: 10, completedLessons: 0,
  continueLessonId: 100 + o.id, continueLessonTitle: null, continueGroupName: null, lastStudiedAt: null, ...o,
});

describe('pickContinueCourse', () => {
  it('escolhe o primeiro em andamento (sem reordenar)', () => {
    const lista = [c({ id: 1 }), c({ id: 2, percent: 30, lastStudiedAt: 10 }), c({ id: 3, percent: 50, lastStudiedAt: 99 })];
    expect(pickContinueCourse(lista)?.id).toBe(2);
  });

  it('ignora concluídos e pasta ausente ao buscar em andamento', () => {
    const lista = [
      c({ id: 1, percent: 100, lastStudiedAt: 5, continueLessonId: null }),
      c({ id: 2, percent: 40, lastStudiedAt: 5, missing: true }),
      c({ id: 3, percent: 10, lastStudiedAt: 5 }),
    ];
    expect(pickContinueCourse(lista)?.id).toBe(3);
  });

  it('sem em andamento, usa o primeiro não iniciado com aula para continuar', () => {
    const lista = [c({ id: 1, continueLessonId: null }), c({ id: 2, missing: true }), c({ id: 3 }), c({ id: 4 })];
    expect(pickContinueCourse(lista)?.id).toBe(3);
  });

  it('sem nenhum candidato, devolve null', () => {
    expect(pickContinueCourse([])).toBeNull();
    expect(pickContinueCourse([c({ id: 1, percent: 100, lastStudiedAt: 1 }), c({ id: 2, missing: true, continueLessonId: null })])).toBeNull();
  });
});
