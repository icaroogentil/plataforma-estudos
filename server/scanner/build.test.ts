import { describe, expect, it } from 'vitest';
import { buildCourse } from './build';
import type { FsNode } from './types';

const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

describe('buildCourse', () => {
  it('monta módulo com aulas ordenadas, pasta de materiais e vínculo por código', () => {
    const course = buildCourse('Curso Exemplo', [
      d(
        'Módulo 01',
        f('M01V02 - Segunda aula.mp4'),
        f('M01V01 - Introdução.mp4'),
        d(
          'Materiais do Módulo 01',
          f('Fichário.pdf'),
          f('M01V02 Roteiro.pdf'),
          f('Pacote.apkg'),
          d('Audios 1', f('AUDIO Narrador B.mp3'), f('AUDIO Narrador A.mp3')),
        ),
      ),
    ]);
    const mod = course.root.groups[0];
    expect(mod.name).toBe('Módulo 01');
    expect(mod.relPath).toBe('Módulo 01');
    expect(mod.lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect(mod.lessons[0].relPath).toBe('Módulo 01/M01V01 - Introdução.mp4');
    expect(mod.lessons[1].attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    expect(mod.lessons[1].attachments[0].kind).toBe('pdf');
    expect(mod.attachments.map((a) => [a.name, a.kind])).toEqual([
      ['AUDIO Narrador A.mp3', 'audio'],
      ['AUDIO Narrador B.mp3', 'audio'],
      ['Fichário.pdf', 'pdf'],
      ['Pacote.apkg', 'arquivo'],
    ]);
    expect(mod.attachments[0].relPath).toBe('Módulo 01/Materiais do Módulo 01/Audios 1/AUDIO Narrador A.mp3');
    expect(course.warnings).toEqual([]);
  });

  it('ordena grupos por número e marca grupos só de anexos', () => {
    const course = buildCourse('Vocab', [
      d('10th week 09-07-2019', f('KITCHEN+PACK+02+BILINGUAL.apkg')),
      d('1st week 26-02-2019', f('AULA 1 - PRIMEIROS PASSOS.mp4'), f('KITCHEN+PACK+01.apkg')),
    ]);
    expect(course.root.groups.map((g) => g.name)).toEqual(['1st week 26-02-2019', '10th week 09-07-2019']);
    const [first, tenth] = course.root.groups;
    expect(first.onlyAttachments).toBe(false);
    expect(tenth.onlyAttachments).toBe(true);
    expect(tenth.lessons).toEqual([]);
    expect(tenth.attachments).toHaveLength(1);
    // o deck solto ao lado de uma aula sem vínculo gera aviso; o grupo só de anexos não
    expect(course.notes).toEqual(['1 arquivo foi para o grupo por não ter vínculo']);
    expect(course.warnings).toEqual([]);
  });

  it('vincula por nome-base quando não há código', () => {
    const course = buildCourse('C', [d('Aulas', f('Aula 3.mp4'), f('Aula 3.pdf'), f('Extra.pdf'))]);
    const g = course.root.groups[0];
    expect(g.lessons[0].attachments.map((a) => a.name)).toEqual(['Aula 3.pdf']);
    expect(g.attachments.map((a) => a.name)).toEqual(['Extra.pdf']);
  });

  it('ignora arquivos ocultos e de sistema', () => {
    const course = buildCourse('C', [f('Thumbs.db'), f('.DS_Store'), f('desktop.ini'), f('aula.mp4')]);
    expect(course.root.lessons).toHaveLength(1);
    expect(course.root.attachments).toEqual([]);
  });

  it('aplica ajustes: ignore, forceGroup e codePattern', () => {
    const tree = [
      d('Módulo 01', f('01 - Aula.mp4'), f('01 - Aula resumo.pdf'), d('Rascunho', f('lixo.mp4'))),
      d('Materiais extras', f('extra.mp4')),
    ];

    const plain = buildCourse('C', tree);
    expect(plain.root.groups[0].lessons[0].attachments).toEqual([]);
    expect(plain.root.attachments.map((a) => a.name)).toEqual(['extra.mp4']);

    const tuned = buildCourse('C', tree, {
      ignore: ['Módulo 01/Rascunho'],
      forceGroup: ['Materiais extras'],
      codePattern: '^\\d+',
    });
    const mod = tuned.root.groups.find((g) => g.name === 'Módulo 01')!;
    expect(mod.groups).toEqual([]);
    expect(mod.lessons[0].attachments.map((a) => a.name)).toEqual(['01 - Aula resumo.pdf']);
    const extra = tuned.root.groups.find((g) => g.name === 'Materiais extras')!;
    expect(extra.lessons.map((l) => l.title)).toEqual(['extra']);
  });

  it('avisa e usa o padrão padrão quando codePattern é inválido', () => {
    const course = buildCourse('C', [f('M01V01 - A.mp4')], { codePattern: '(' });
    expect(course.warnings[0]).toMatch(/Padrão de código inválido/);
    expect(course.root.lessons[0].title).toBe('A');
  });

  it('código repetido entre aulas do grupo não liga o anexo à primeira; usa o nome-base', () => {
    const course = buildCourse('C', [
      f('Cap1 - Parte 1.mp4'),
      f('Cap1 - Parte 2.mp4'),
      f('Cap1 - Parte 2.pdf'),
      f('Cap1 - Outro.pdf'),
    ]);
    const [p1, p2] = course.root.lessons;
    expect(p1.title).toMatch(/Parte 1/);
    expect(p2.title).toMatch(/Parte 2/);
    expect(p1.attachments).toEqual([]);
    expect(p2.attachments.map((a) => a.name)).toEqual(['Cap1 - Parte 2.pdf']);
    expect(course.root.attachments.map((a) => a.name)).toEqual(['Cap1 - Outro.pdf']);
  });
});
