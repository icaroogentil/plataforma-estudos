import type { TreeAttachmentDto, TreeGroupDto, TreeLessonDto } from '../../shared/dto';

/** Funções puras sobre a árvore do curso. A ordem de estudo é a do servidor: aulas do grupo, depois os subgrupos. */

export interface FoundLesson {
  lesson: TreeLessonDto;
  /** Grupo que contém a aula (pode ser a própria raiz). */
  group: TreeGroupDto;
  /** Da raiz até `group`, inclusive. */
  path: TreeGroupDto[];
  /** Módulo de primeiro nível que contém a aula; null se a aula está direto na raiz. */
  module: TreeGroupDto | null;
}

export function findLesson(root: TreeGroupDto, id: number): FoundLesson | null {
  const walk = (g: TreeGroupDto, path: TreeGroupDto[]): FoundLesson | null => {
    const here = [...path, g];
    const lesson = g.lessons.find((l) => l.id === id);
    if (lesson) return { lesson, group: g, path: here, module: here[1] ?? null };
    for (const sub of g.groups) {
      const r = walk(sub, here);
      if (r) return r;
    }
    return null;
  };
  return walk(root, []);
}

/** Aulas disponíveis (não ausentes) na ordem de estudo. */
function availableInOrder(g: TreeGroupDto): TreeLessonDto[] {
  return [...g.lessons.filter((l) => !l.missing), ...g.groups.flatMap(availableInOrder)];
}

export interface LessonPosition {
  /** 1-based, na ordem de estudo do curso inteiro. */
  index: number;
  total: number;
  /** Módulo de primeiro nível (null = aula direto na raiz; os números "no módulo" valem para a raiz). */
  module: TreeGroupDto | null;
  indexInModule: number;
  totalInModule: number;
}

/** Posição da aula ("Aula 12 de 24"). Null se a aula não existe ou está ausente. */
export function lessonPosition(root: TreeGroupDto, id: number): LessonPosition | null {
  const found = findLesson(root, id);
  if (!found || found.lesson.missing) return null;
  const all = availableInOrder(root);
  const index = all.findIndex((l) => l.id === id);
  if (index < 0) return null;
  const inModule = found.module ? availableInOrder(found.module) : [...root.lessons.filter((l) => !l.missing)];
  return {
    index: index + 1,
    total: all.length,
    module: found.module,
    indexInModule: inModule.findIndex((l) => l.id === id) + 1,
    totalInModule: inModule.length,
  };
}

function allLessons(g: TreeGroupDto): TreeLessonDto[] {
  return [...g.lessons, ...g.groups.flatMap(allLessons)];
}

export interface Remaining {
  seconds: number;
  /** Alguma aula pendente tem duração desconhecida: a UI deve omitir ou avisar ("pelo menos"). */
  unknown: boolean;
}

/** Soma das durações das aulas não concluídas e não ausentes. */
export function remainingSec(group: TreeGroupDto): Remaining {
  let seconds = 0;
  let unknown = false;
  for (const l of allLessons(group)) {
    if (l.completed || l.missing) continue;
    if (l.durationSec === null) unknown = true;
    else seconds += l.durationSec;
  }
  return { seconds, unknown };
}

export interface GroupStats {
  /** Todas as aulas, inclusive ausentes. */
  total: number;
  /** Aulas não ausentes. */
  available: number;
  completed: number;
  missing: number;
  /** Duração das aulas disponíveis com duração conhecida. */
  durationSec: number;
  remainingSec: number;
  /** Alguma aula disponível sem duração conhecida (os totais de tempo são mínimos). */
  unknownDuration: boolean;
}

export function groupStats(group: TreeGroupDto): GroupStats {
  const lessons = allLessons(group);
  const available = lessons.filter((l) => !l.missing);
  const rem = remainingSec(group);
  return {
    total: lessons.length,
    available: available.length,
    completed: available.filter((l) => l.completed).length,
    missing: lessons.length - available.length,
    durationSec: available.reduce((s, l) => s + (l.durationSec ?? 0), 0),
    remainingSec: rem.seconds,
    unknownDuration: available.some((l) => l.durationSec === null),
  };
}

export interface ModuleSegment {
  id: number;
  name: string;
  /** Aulas disponíveis. */
  total: number;
  completed: number;
  /** 0 a 1. */
  fraction: number;
}

/**
 * Segmentos do mapa do curso: um por módulo de primeiro nível com aulas disponíveis.
 * Se houver aulas direto na raiz, um segmento inicial usa o id e o nome da raiz.
 */
export function moduleSegments(root: TreeGroupDto): ModuleSegment[] {
  const seg = (id: number, name: string, lessons: TreeLessonDto[]): ModuleSegment | null => {
    const avail = lessons.filter((l) => !l.missing);
    if (avail.length === 0) return null;
    const completed = avail.filter((l) => l.completed).length;
    return { id, name, total: avail.length, completed, fraction: completed / avail.length };
  };
  return [
    seg(root.id, root.name, root.lessons),
    ...root.groups.map((g) => seg(g.id, g.name, allLessons(g))),
  ].filter((s): s is ModuleSegment => s !== null);
}

export interface TreeFilter {
  texto: string;
  ocultarConcluidas: boolean;
}

const normalize = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Filtra a árvore sem mutá-la. Texto: título da aula e nome de anexos do grupo (sem acentos/maiúsculas).
 * Grupos sem nenhum resultado somem; a raiz é sempre devolvida. Sem filtros, devolve a mesma árvore.
 */
export function filterTree(root: TreeGroupDto, { texto, ocultarConcluidas }: TreeFilter): TreeGroupDto {
  const q = normalize(texto.trim());
  if (!q && !ocultarConcluidas) return root;
  const keepLesson = (l: TreeLessonDto): boolean =>
    !(ocultarConcluidas && l.completed) && (!q || normalize(l.title).includes(q));
  const keepAtt = (a: TreeAttachmentDto): boolean => !q || normalize(a.name).includes(q);
  const walk = (g: TreeGroupDto): TreeGroupDto | null => {
    const lessons = g.lessons.filter(keepLesson);
    const attachments = g.attachments.filter(keepAtt);
    const groups = g.groups.map(walk).filter((x): x is TreeGroupDto => x !== null);
    if (lessons.length + attachments.length + groups.length === 0) return null;
    return { ...g, lessons, attachments, groups };
  };
  const r = walk(root);
  return r ?? { ...root, lessons: [], attachments: [], groups: [] };
}

/** Marca/desmarca uma aula na árvore sem mutá-la (atualização otimista do cache). Id inexistente devolve a mesma árvore. */
export function setLessonCompleted(root: TreeGroupDto, id: number, completed: boolean): TreeGroupDto {
  const walk = (g: TreeGroupDto): TreeGroupDto => {
    const i = g.lessons.findIndex((l) => l.id === id);
    if (i >= 0) {
      const lessons = g.lessons.map((l, j) => (j === i ? { ...l, completed } : l));
      return { ...g, lessons };
    }
    const groups = g.groups.map(walk);
    return groups.some((x, j) => x !== g.groups[j]) ? { ...g, groups } : g;
  };
  return walk(root);
}

export type AfterLesson =
  | {
      kind: 'next';
      nextId: number;
      /** Null quando a árvore ainda não carregou. */
      title: string | null;
      durationSec: number | null;
      /** Preenchidos só quando a próxima aula está em outro módulo (ids de primeiro nível diferentes). */
      nextModule: string | null;
      endedModule: string | null;
    }
  | {
      kind: 'end';
      /** Aulas disponíveis ainda não concluídas, sem contar a atual; null se a árvore não carregou. */
      pending: number | null;
    };

/**
 * O que vem depois do fim de uma aula. `nextId` é o do servidor, que já pula aulas ausentes.
 * Sem próxima aula, é o fim do curso (a ordem de estudo cobre todos os módulos).
 */
export function afterLesson(root: TreeGroupDto | undefined, lessonId: number, nextId: number | null): AfterLesson {
  if (nextId === null) {
    const pending = root ? allLessons(root).filter((l) => !l.missing && !l.completed && l.id !== lessonId).length : null;
    return { kind: 'end', pending };
  }
  const next = root ? findLesson(root, nextId) : null;
  const cur = root ? findLesson(root, lessonId) : null;
  const crossing = !!next && !!cur && (next.module?.id ?? null) !== (cur.module?.id ?? null);
  return {
    kind: 'next',
    nextId,
    title: next?.lesson.title ?? null,
    durationSec: next?.lesson.durationSec ?? null,
    nextModule: crossing ? (next?.module?.name ?? null) : null,
    endedModule: crossing ? (cur?.module?.name ?? null) : null,
  };
}

export interface TreeIndex {
  /** Todos os grupos da árvore completa, por id (inclui a raiz). */
  groups: Map<number, TreeGroupDto>;
  /** Posição 1-based de cada aula dentro do seu grupo, na árvore completa. */
  numbers: Map<number, number>;
}

/** Indexa a árvore completa: com a árvore filtrada, números e estatísticas continuam os do original. */
export function indexTree(root: TreeGroupDto): TreeIndex {
  const groups = new Map<number, TreeGroupDto>();
  const numbers = new Map<number, number>();
  const walk = (g: TreeGroupDto): void => {
    groups.set(g.id, g);
    g.lessons.forEach((l, i) => numbers.set(l.id, i + 1));
    g.groups.forEach(walk);
  };
  walk(root);
  return { groups, numbers };
}

/** Aulas + anexos presentes na árvore (a contagem de resultados da busca). */
export function countResults(root: TreeGroupDto): number {
  return root.lessons.length + root.attachments.length + root.groups.reduce((s, g) => s + countResults(g), 0);
}

export interface TextPart {
  text: string;
  match: boolean;
}

/**
 * Divide `text` em trechos casados e não casados com `query`, sem acentos e sem maiúsculas.
 * Os trechos preservam o texto original (acentos e caixa); juntos, reconstroem `text`.
 */
export function splitByQuery(text: string, query: string): TextPart[] {
  if (text === '') return [];
  const q = normalize(query.trim());
  if (!q) return [{ text, match: false }];
  // Normaliza por caractere para saber de qual trecho do original veio cada letra do texto normalizado.
  let norm = '';
  const origin: number[] = []; // índice, no original, de cada unidade de `norm`
  let i = 0;
  for (const ch of text) {
    const n = normalize(ch);
    for (let k = 0; k < n.length; k++) origin.push(i);
    norm += n;
    i += ch.length;
  }
  const parts: TextPart[] = [];
  let cursor = 0;
  let from = 0;
  for (;;) {
    const at = norm.indexOf(q, from);
    if (at < 0) break;
    const start = origin[at];
    let end = origin[at + q.length - 1];
    end += String.fromCodePoint(text.codePointAt(end) as number).length;
    // acentos combinantes logo depois da última letra casada fazem parte dela
    while (end < text.length && normalize(String.fromCodePoint(text.codePointAt(end) as number)) === '') {
      end += String.fromCodePoint(text.codePointAt(end) as number).length;
    }
    if (start > cursor) parts.push({ text: text.slice(cursor, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    cursor = end;
    from = at + q.length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false });
  return parts.length ? parts : [{ text, match: false }];
}
