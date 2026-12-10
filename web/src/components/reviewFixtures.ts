import type { TreeAttachmentDto, TreeGroupDto, TreeLessonDto } from '../../../shared/dto';

export const aula = (id: number, over: Partial<TreeLessonDto> = {}): TreeLessonDto => ({
  id,
  title: `Aula ${id}`,
  durationSec: 600,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
  ...over,
});

export const anexo = (id: number, name: string, kind: TreeAttachmentDto['kind'] = 'pdf'): TreeAttachmentDto => ({
  id,
  name,
  kind,
  size: 1000,
});

export const grupo = (id: number, name: string, over: Partial<TreeGroupDto> = {}): TreeGroupDto => ({
  id,
  name,
  kind: 'normal',
  lessons: [],
  attachments: [],
  groups: [],
  ...over,
});

/** Árvore de exemplo: 2 módulos (3 aulas, 1 ausente) + grupo só de materiais com 2 arquivos + anexo no módulo A. */
export function arvoreExemplo(): TreeGroupDto {
  return grupo(1, 'Curso Exemplo', {
    groups: [
      grupo(2, 'Módulo A', {
        lessons: [aula(10, { durationSec: 600 }), aula(11, { durationSec: 1200, warnings: ['indice_no_fim'] })],
        attachments: [anexo(100, 'Apostila A.pdf')],
      }),
      grupo(3, 'Módulo B', { lessons: [aula(12, { missing: true, durationSec: null })] }),
      grupo(4, 'Decks', {
        kind: 'so_anexos',
        attachments: [anexo(101, 'Deck 1.apkg', 'arquivo'), anexo(102, 'Deck 2.apkg', 'arquivo')],
      }),
    ],
  });
}
