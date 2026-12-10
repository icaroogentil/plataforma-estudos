import { skipToken, useQuery } from '@tanstack/react-query';
import { useMatch } from 'react-router-dom';
import type { CourseTreeDto, LessonDetailDto } from '../../../shared/dto';

export interface Passo {
  rotulo: string;
  /** Ausente no passo atual. */
  to?: string;
}

/**
 * Trilha hierárquica da rota atual. Só LÊ o cache do TanStack Query (queryFn = skipToken: nunca
 * dispara requisição), e reage quando a página carrega os dados.
 */
export function useBreadcrumb(): Passo[] {
  const aula = useMatch('/aula/:id');
  const curso = useMatch('/curso/:id');
  const revisao = useMatch('/revisao/:id');
  const aulaId = Number(aula?.params.id);
  const cursoId = Number((curso ?? revisao)?.params.id);

  const l = useQuery<LessonDetailDto>({ queryKey: ['lesson', aulaId], queryFn: skipToken }).data;
  const c = useQuery<CourseTreeDto>({ queryKey: ['course', cursoId], queryFn: skipToken }).data;

  const biblioteca: Passo = { rotulo: 'Biblioteca', to: '/' };
  if (aula) {
    return [
      biblioteca,
      { rotulo: l?.courseName ?? 'Curso', to: l ? `/curso/${l.courseId}` : undefined },
      { rotulo: l?.title ?? 'Aula' },
    ];
  }
  if (curso) return [biblioteca, { rotulo: c?.name ?? 'Curso' }];
  if (revisao) return [biblioteca, { rotulo: c ? `Revisar: ${c.name}` : 'Revisão' }];
  return [{ rotulo: 'Biblioteca' }];
}
