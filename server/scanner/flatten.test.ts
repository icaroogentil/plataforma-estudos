import { describe, expect, it } from 'vitest';
import { buildCourse } from './build';
import { flattenCourse } from './flatten';
import type { FsNode } from './types';

const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

describe('flattenCourse', () => {
  it('lista grupos em pré-ordem, aulas e anexos com seus donos', () => {
    const course = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - A.mp4', 10), d('Materiais', f('M01V01 Notas.pdf', 5), f('Pacote.apkg', 7))),
      d('Módulo 02', f('M02V01 - B.mp4', 20)),
    ]);
    const flat = flattenCourse(course);

    expect(flat.groups.map((g) => [g.path, g.parentPath, g.sortKey])).toEqual([
      ['', null, 0],
      ['Módulo 01', '', 0],
      ['Módulo 02', '', 1],
    ]);
    expect(flat.lessons.map((l) => [l.path, l.groupPath])).toEqual([
      ['Módulo 01/M01V01 - A.mp4', 'Módulo 01'],
      ['Módulo 02/M02V01 - B.mp4', 'Módulo 02'],
    ]);
    expect(flat.attachments.map((a) => [a.path, a.lessonPath])).toEqual([
      ['Módulo 01/Materiais/M01V01 Notas.pdf', 'Módulo 01/M01V01 - A.mp4'],
      ['Módulo 01/Materiais/Pacote.apkg', null],
    ]);
  });
});
