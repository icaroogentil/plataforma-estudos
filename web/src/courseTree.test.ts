import { describe, expect, it } from 'vitest';
import type { TreeGroupDto, TreeLessonDto } from '../../shared/dto';
import { afterLesson, countResults, filterTree, indexTree, splitByQuery, findLesson, groupStats, lessonPosition, moduleSegments, remainingSec, setLessonCompleted } from './courseTree';

let nextId = 1;
const lesson = (title: string, o: Partial<TreeLessonDto> = {}): TreeLessonDto => ({
  id: nextId++, title, durationSec: 60, positionSec: 0, completed: false, missing: false, warnings: [], ...o,
});
const att = (name: string) => ({ id: nextId++, name, kind: 'pdf' as const, size: 10 });
const group = (name: string, o: Partial<TreeGroupDto> = {}): TreeGroupDto => ({
  id: nextId++, name, kind: 'normal', lessons: [], attachments: [], groups: [], ...o,
});

// root: [r1] | M1: [a1 (feita), a2] + sub S1: [s1, s2 (ausente)] | M2: [b1 (sem duração)] | M3 so_anexos
function build() {
  nextId = 1;
  const r1 = lesson('Introdução', { durationSec: 30 });
  const a1 = lesson('Aula um', { completed: true, durationSec: 100 });
  const a2 = lesson('Aula dois', { durationSec: 200 });
  const s1 = lesson('Subaula ação', { durationSec: 50 });
  const s2 = lesson('Subaula ausente', { missing: true, durationSec: 999 });
  const b1 = lesson('Outra', { durationSec: null });
  const s = group('Sub', { lessons: [s1, s2] });
  const m1 = group('Módulo 1', { lessons: [a1, a2], groups: [s], attachments: [att('Resumo.pdf')] });
  const m2 = group('Módulo 2', { lessons: [b1] });
  const m3 = group('Materiais', { kind: 'so_anexos', attachments: [att('Planilha Avançada.xlsx')] });
  const root = group('raiz', { lessons: [r1], groups: [m1, m2, m3] });
  return { root, r1, a1, a2, s1, s2, b1, s, m1, m2, m3 };
}

describe('findLesson', () => {
  it('acha aula aninhada com o caminho de grupos', () => {
    const t = build();
    const r = findLesson(t.root, t.s1.id)!;
    expect(r.lesson).toBe(t.s1);
    expect(r.group).toBe(t.s);
    expect(r.path.map((g) => g.name)).toEqual(['raiz', 'Módulo 1', 'Sub']);
    expect(r.module).toBe(t.m1);
  });
  it('aula na raiz não tem módulo', () => {
    const t = build();
    const r = findLesson(t.root, t.r1.id)!;
    expect(r.module).toBeNull();
    expect(r.group).toBe(t.root);
  });
  it('devolve null se não existe, ou com árvore vazia', () => {
    expect(findLesson(build().root, 9999)).toBeNull();
    expect(findLesson(group('vazia'), 1)).toBeNull();
  });
});

describe('lessonPosition', () => {
  it('usa a ordem de estudo (aulas do grupo, depois subgrupos) ignorando ausentes', () => {
    const t = build();
    expect(lessonPosition(t.root, t.r1.id)).toMatchObject({ index: 1, total: 5 });
    expect(lessonPosition(t.root, t.a2.id)).toMatchObject({ index: 3, total: 5 });
    const p = lessonPosition(t.root, t.s1.id)!;
    expect(p).toMatchObject({ index: 4, total: 5, indexInModule: 3, totalInModule: 3 });
    expect(p.module).toBe(t.m1);
    expect(lessonPosition(t.root, t.b1.id)).toMatchObject({ index: 5, indexInModule: 1, totalInModule: 1 });
  });
  it('aula ausente ou inexistente: null', () => {
    const t = build();
    expect(lessonPosition(t.root, t.s2.id)).toBeNull();
    expect(lessonPosition(t.root, 9999)).toBeNull();
  });
  it('aula na raiz usa a raiz como contexto do módulo', () => {
    const t = build();
    expect(lessonPosition(t.root, t.r1.id)).toMatchObject({ module: null, indexInModule: 1, totalInModule: 1 });
  });
});

describe('remainingSec', () => {
  it('soma só aulas não concluídas e não ausentes, recursivamente', () => {
    const t = build();
    expect(remainingSec(t.m1)).toEqual({ seconds: 250, unknown: false });
  });
  it('marca duração desconhecida', () => {
    const t = build();
    expect(remainingSec(t.m2)).toEqual({ seconds: 0, unknown: true });
    expect(remainingSec(t.root)).toEqual({ seconds: 280, unknown: true });
  });
  it('ausente com duração nula não conta como desconhecida; grupo vazio e so_anexos dão zero', () => {
    const t = build();
    t.s2.durationSec = null;
    expect(remainingSec(t.s).unknown).toBe(false);
    expect(remainingSec(t.m3)).toEqual({ seconds: 0, unknown: false });
    expect(remainingSec(group('x'))).toEqual({ seconds: 0, unknown: false });
  });
});

describe('groupStats', () => {
  it('conta recursivamente', () => {
    const t = build();
    expect(groupStats(t.m1)).toEqual({
      total: 4, available: 3, completed: 1, missing: 1, durationSec: 350, remainingSec: 250, unknownDuration: false,
    });
  });
  it('raiz inteira e duração desconhecida', () => {
    const t = build();
    expect(groupStats(t.root)).toMatchObject({ total: 6, available: 5, completed: 1, missing: 1, durationSec: 380, remainingSec: 280, unknownDuration: true });
  });
  it('so_anexos e vazio zerados', () => {
    const t = build();
    const zero = { total: 0, available: 0, completed: 0, missing: 0, durationSec: 0, remainingSec: 0, unknownDuration: false };
    expect(groupStats(t.m3)).toEqual(zero);
    expect(groupStats(group('v'))).toEqual(zero);
  });
});

describe('moduleSegments', () => {
  it('um segmento por módulo com aulas, com fração concluída', () => {
    const t = build();
    expect(moduleSegments(t.root)).toEqual([
      { id: t.root.id, name: 'raiz', total: 1, completed: 0, fraction: 0 },
      { id: t.m1.id, name: 'Módulo 1', total: 3, completed: 1, fraction: 1 / 3 },
      { id: t.m2.id, name: 'Módulo 2', total: 1, completed: 0, fraction: 0 },
    ]);
  });
  it('árvore vazia: lista vazia', () => {
    expect(moduleSegments(group('vazia'))).toEqual([]);
  });
});

describe('filterTree', () => {
  it('sem filtros devolve a árvore inalterada', () => {
    const t = build();
    expect(filterTree(t.root, { texto: '  ', ocultarConcluidas: false })).toBe(t.root);
  });
  it('busca ignora acentos e maiúsculas e mantém só módulos com resultado', () => {
    const t = build();
    const r = filterTree(t.root, { texto: 'ACAO', ocultarConcluidas: false });
    expect(r.lessons).toEqual([]);
    expect(r.groups.map((g) => g.name)).toEqual(['Módulo 1']);
    expect(r.groups[0].lessons).toEqual([]);
    expect(r.groups[0].attachments).toEqual([]);
    expect(r.groups[0].groups[0].lessons.map((l) => l.title)).toEqual(['Subaula ação']);
  });
  it('busca em anexos do módulo e de grupos so_anexos', () => {
    const t = build();
    const r = filterTree(t.root, { texto: 'resumo', ocultarConcluidas: false });
    expect(r.groups.map((g) => g.name)).toEqual(['Módulo 1']);
    expect(r.groups[0].attachments.map((a) => a.name)).toEqual(['Resumo.pdf']);
    const r2 = filterTree(t.root, { texto: 'avancada', ocultarConcluidas: false });
    expect(r2.groups.map((g) => g.name)).toEqual(['Materiais']);
  });
  it('ocultarConcluidas esconde aulas concluídas e módulos que ficam sem nada', () => {
    const t = build();
    const r = filterTree(t.root, { texto: '', ocultarConcluidas: true });
    expect(r.groups[0].lessons.map((l) => l.title)).toEqual(['Aula dois']);
    const r2 = filterTree(t.root, { texto: 'aula um', ocultarConcluidas: true });
    expect(r2.groups).toEqual([]);
    expect(r2.lessons).toEqual([]);
  });
  it('sem resultado ou árvore vazia: raiz vazia', () => {
    const t = build();
    const r = filterTree(t.root, { texto: 'zzz', ocultarConcluidas: false });
    expect(r.groups).toEqual([]);
    expect(r.lessons).toEqual([]);
    expect(filterTree(group('v'), { texto: 'a', ocultarConcluidas: true }).groups).toEqual([]);
  });
  it('não muta a árvore original', () => {
    const t = build();
    filterTree(t.root, { texto: 'sub', ocultarConcluidas: true });
    expect(t.root.groups).toHaveLength(3);
    expect(t.m1.lessons).toHaveLength(2);
  });
});

describe('setLessonCompleted', () => {
  const mk = (id: number, completed: boolean) => ({ id, title: `A${id}`, durationSec: 60, positionSec: 0, completed, missing: false, warnings: [] });
  const root = {
    id: 1, name: 'R', kind: 'normal' as const, attachments: [],
    lessons: [mk(1, false)],
    groups: [{ id: 2, name: 'M', kind: 'normal' as const, attachments: [], groups: [], lessons: [mk(2, false), mk(3, true)] }],
  };

  it('marca a aula em qualquer nível sem mutar a árvore original', () => {
    const next = setLessonCompleted(root, 2, true);
    expect(next.groups[0].lessons[0].completed).toBe(true);
    expect(root.groups[0].lessons[0].completed).toBe(false);
    expect(next.lessons[0]).toBe(root.lessons[0]);
  });

  it('desmarca', () => {
    expect(setLessonCompleted(root, 3, false).groups[0].lessons[1].completed).toBe(false);
  });

  it('id inexistente devolve a mesma árvore', () => {
    expect(setLessonCompleted(root, 99, true)).toBe(root);
  });
});

describe('afterLesson', () => {
  it('próxima no mesmo módulo: sem aviso de troca de módulo', () => {
    const t = build();
    const r = afterLesson(t.root, t.a1.id, t.a2.id);
    expect(r).toEqual({ kind: 'next', nextId: t.a2.id, title: 'Aula dois', durationSec: 200, nextModule: null, endedModule: null });
  });

  it('próxima em outro módulo (pulando a ausente): traz o módulo que acabou e o seguinte', () => {
    const t = build();
    const r = afterLesson(t.root, t.s1.id, t.b1.id);
    expect(r).toEqual({ kind: 'next', nextId: t.b1.id, title: 'Outra', durationSec: null, nextModule: 'Módulo 2', endedModule: 'Módulo 1' });
  });

  it('da raiz para um módulo: só o módulo seguinte', () => {
    const t = build();
    const r = afterLesson(t.root, t.r1.id, t.a1.id);
    expect(r).toMatchObject({ kind: 'next', nextModule: 'Módulo 1', endedModule: null });
  });

  it('sem próxima: fim do curso com as pendentes (exceto a atual, ausentes e concluídas)', () => {
    const t = build();
    expect(afterLesson(t.root, t.b1.id, null)).toEqual({ kind: 'end', pending: 3 });
  });

  it('sem árvore: próxima sem título; sem próxima, pendentes desconhecidas', () => {
    expect(afterLesson(undefined, 1, 2)).toEqual({ kind: 'next', nextId: 2, title: null, durationSec: null, nextModule: null, endedModule: null });
    expect(afterLesson(undefined, 1, null)).toEqual({ kind: 'end', pending: null });
  });
});

describe('splitByQuery', () => {
  const join = (p: { text: string; match: boolean }[]) => p.map((x) => x.text).join('');
  it('sem termo devolve um trecho só, não casado', () => {
    expect(splitByQuery('Aula um', '  ')).toEqual([{ text: 'Aula um', match: false }]);
  });
  it('divide em trechos casados e não casados preservando o original', () => {
    expect(splitByQuery('Present Perfect na prática', 'PERFECT')).toEqual([
      { text: 'Present ', match: false },
      { text: 'Perfect', match: true },
      { text: ' na prática', match: false },
    ]);
  });
  it('ignora acentos nos dois lados e mantém o acento do original', () => {
    expect(splitByQuery('Subaula ação', 'acao')).toEqual([
      { text: 'Subaula ', match: false },
      { text: 'ação', match: true },
    ]);
    expect(splitByQuery('Acao', 'ação')).toEqual([{ text: 'Acao', match: true }]);
  });
  it('acento decomposto no original fica dentro do trecho casado', () => {
    const decomposto = 'a\u0301gua clara';
    const r = splitByQuery(decomposto, 'agua');
    expect(r[0]).toEqual({ text: 'a\u0301gua', match: true });
    expect(join(r)).toBe(decomposto);
  });
  it('marca todas as ocorrências', () => {
    const r = splitByQuery('aba aba', 'ab');
    expect(r.filter((x) => x.match).map((x) => x.text)).toEqual(['ab', 'ab']);
    expect(join(r)).toBe('aba aba');
  });
  it('sem ocorrência, um trecho não casado; caracteres especiais não são regex', () => {
    expect(splitByQuery('Aula (1)', 'xyz')).toEqual([{ text: 'Aula (1)', match: false }]);
    expect(splitByQuery('Aula (1)', '(1)')).toEqual([
      { text: 'Aula ', match: false },
      { text: '(1)', match: true },
    ]);
  });
  it('texto vazio devolve lista vazia de texto', () => {
    expect(splitByQuery('', 'a')).toEqual([]);
  });
});

describe('countResults', () => {
  it('soma aulas e anexos de toda a árvore filtrada', () => {
    const t = build();
    expect(countResults(t.root)).toBe(8); // 6 aulas (r1, a1, a2, s1, s2, b1) + 2 anexos
    const r = filterTree(t.root, { texto: 'aula', ocultarConcluidas: false });
    expect(countResults(r)).toBe(4);
  });
});

describe('indexTree', () => {
  it('mapeia grupos por id e a posição 1-based de cada aula dentro do seu grupo', () => {
    const t = build();
    const idx = indexTree(t.root);
    expect(idx.groups.get(t.m1.id)).toBe(t.m1);
    expect(idx.groups.get(t.s.id)).toBe(t.s);
    expect(idx.numbers.get(t.a2.id)).toBe(2);
    expect(idx.numbers.get(t.s1.id)).toBe(1);
    expect(idx.numbers.get(t.r1.id)).toBe(1);
  });
});
