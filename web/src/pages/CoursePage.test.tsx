// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseTreeDto, LibraryCourseDto, TreeLessonDto } from '../../../shared/dto';
import { mockFetch, renderRoute } from '../test-utils';
import { CoursePage } from './CoursePage';

const lesson = (id: number, over: Partial<TreeLessonDto> = {}): TreeLessonDto => ({
  id,
  title: `Aula ${id}`,
  durationSec: 1800,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
  ...over,
});

function curso(over: Partial<CourseTreeDto> = {}, lessons?: { a: TreeLessonDto[]; b: TreeLessonDto[] }): CourseTreeDto {
  const a = lessons?.a ?? [lesson(1, { completed: true, durationSec: 600 }), lesson(2, { durationSec: 600 })];
  const b = lessons?.b ?? [lesson(3, { durationSec: 3600 }), lesson(4, { durationSec: 1800 })];
  return {
    id: 5,
    name: 'Curso Exemplo',
    status: 'confirmado',
    missing: false,
    percent: 25,
    totalLessons: 4,
    completedLessons: 1,
    warnings: [],
    root: {
      id: 1,
      name: 'Curso Exemplo',
      kind: 'normal',
      lessons: [],
      attachments: [],
      groups: [
        { id: 2, name: 'Módulo A', kind: 'normal', lessons: a, attachments: [], groups: [] },
        { id: 3, name: 'Módulo B', kind: 'normal', lessons: b, attachments: [], groups: [] },
      ],
    },
    ...over,
  };
}

const biblioteca = (continueLessonId: number | null): LibraryCourseDto[] => [
  {
    id: 5,
    name: 'Curso Exemplo',
    status: 'confirmado',
    missing: false,
    percent: 25,
    totalLessons: 4,
    completedLessons: 1,
    continueLessonId,
    continueLessonTitle: continueLessonId ? `Aula ${continueLessonId}` : null,
    continueGroupName: null,
    lastStudiedAt: 1,
  },
];

function abrir(c: CourseTreeDto, lib?: LibraryCourseDto[], url = '/curso/5') {
  mockFetch({ '/api/courses/5': c, ...(lib ? { '/api/library': lib } : {}) });
  return renderRoute(<CoursePage />, '/curso/:id', url);
}

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('CoursePage: cabeçalho', () => {
  it('mostra nome, percentual, contagem e tempo restante', async () => {
    abrir(curso(), biblioteca(3));
    expect(await screen.findByRole('heading', { level: 1, name: 'Curso Exemplo' })).toBeInTheDocument();
    expect(screen.getByText('25% · 1 de 4 aulas')).toBeInTheDocument();
    // 600 + 3600 + 1800 = 6000 s
    expect(screen.getByText('Faltam 1 h 40 min')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Progresso de Curso Exemplo/ })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('img', { name: /Progresso por módulo/ })).toBeInTheDocument();
  });

  it('omite o tempo restante quando alguma duração é desconhecida', async () => {
    abrir(curso({}, { a: [lesson(1, { completed: true }), lesson(2, { durationSec: null })], b: [lesson(3)] }), biblioteca(2));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/Faltam/)).toBeNull();
  });

  it('aviso de pasta ausente', async () => {
    abrir(curso({ missing: true }), biblioteca(3));
    expect(await screen.findByRole('alert')).toHaveTextContent('A pasta deste curso não foi encontrada');
  });
});

describe('CoursePage: Continuar / Começar', () => {
  it('leva à aula de continueLessonId do cache da biblioteca', async () => {
    abrir(curso(), biblioteca(3));
    const link = await screen.findByRole('link', { name: /^Continuar/ });
    expect(link).toHaveAttribute('href', '/aula/3');
    expect(link).toHaveTextContent('Módulo B');
    expect(link).toHaveTextContent('Aula 1');
    expect(link).toHaveTextContent('Aula 3');
  });

  it('sem biblioteca (erro) cai para a primeira aula não concluída', async () => {
    abrir(curso());
    expect(await screen.findByRole('link', { name: /^Continuar/ })).toHaveAttribute('href', '/aula/2');
  });

  it('continueLessonId que não existe na árvore também cai para a primeira não concluída', async () => {
    abrir(curso(), biblioteca(999));
    expect(await screen.findByRole('link', { name: /^Continuar/ })).toHaveAttribute('href', '/aula/2');
  });

  it('curso sem progresso: "Começar curso" na primeira aula disponível', async () => {
    const c = curso({ percent: 0, completedLessons: 0 }, { a: [lesson(1, { missing: true }), lesson(2)], b: [lesson(3)] });
    abrir(c, biblioteca(null));
    const link = await screen.findByRole('link', { name: /^Começar curso/ });
    expect(link).toHaveAttribute('href', '/aula/2');
    expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
  });

  it('curso concluído: selo e "Rever do início"', async () => {
    const c = curso(
      { percent: 100, completedLessons: 3 },
      { a: [lesson(1, { completed: true })], b: [lesson(3, { completed: true }), lesson(4, { completed: true })] },
    );
    abrir(c, biblioteca(null));
    expect(await screen.findByRole('link', { name: /^Rever do início/ })).toHaveAttribute('href', '/aula/1');
    expect(screen.getByText('Curso concluído')).toBeInTheDocument();
  });
});

describe('CoursePage: módulos', () => {
  it('abre só o módulo da aula a continuar; as linhas dos recolhidos não estão no DOM', async () => {
    abrir(curso(), biblioteca(3));
    const a = await screen.findByRole('button', { name: /Módulo A/ });
    const b = screen.getByRole('button', { name: /Módulo B/ });
    expect(b).toHaveAttribute('aria-expanded', 'true');
    expect(a).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: /Aula 4/ })).toHaveAttribute('href', '/aula/4');
    expect(screen.queryByRole('link', { name: /Aula 2$/ })).toBeNull();
  });

  it('expandir monta as linhas e persiste; recarregar respeita o salvo', async () => {
    const view = abrir(curso(), biblioteca(3));
    fireEvent.click(await screen.findByRole('button', { name: /Módulo A/ }));
    expect(screen.getByRole('link', { name: /Aula 2/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('estudos.abertos.5') as string).sort()).toEqual([2, 3]);
    view.unmount();

    abrir(curso(), biblioteca(3));
    expect(await screen.findByRole('button', { name: /Módulo A/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('o salvo vale sobre o padrão (inclusive tudo recolhido)', async () => {
    localStorage.setItem('estudos.abertos.5', '[]');
    abrir(curso(), biblioteca(3));
    expect(await screen.findByRole('button', { name: /Módulo B/ })).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('a.lesson-row[href="/aula/3"]')).toBeNull();
  });

  it('recolher persiste', async () => {
    abrir(curso(), biblioteca(3));
    fireEvent.click(await screen.findByRole('button', { name: /Módulo B/ }));
    expect(JSON.parse(localStorage.getItem('estudos.abertos.5') as string)).toEqual([]);
  });

  it('âncora #m-<id> abre o módulo e rola até ele', async () => {
    abrir(curso(), biblioteca(3), '/curso/5#m-2');
    expect(await screen.findByRole('button', { name: /Módulo A/ })).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('link', { name: /Aula 2/ })).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalled();
    const alvo = scrollIntoView.mock.contexts.at(-1) as HTMLElement;
    expect(alvo.id).toBe('m-2');
  });

  it('a aula a continuar fica destacada dentro do módulo aberto', async () => {
    abrir(curso(), biblioteca(3));
    await screen.findByRole('button', { name: /Módulo B/ });
    expect(document.querySelector('a.lesson-row[href="/aula/3"]')?.className).toMatch(/lesson-row-current/);
    expect(document.querySelector('a.lesson-row[href="/aula/4"]')?.className).not.toMatch(/lesson-row-current/);
  });

  it('aula ausente aparece com aviso', async () => {
    abrir(curso({}, { a: [lesson(1, { completed: true })], b: [lesson(3, { missing: true, durationSec: null }), lesson(4)] }), biblioteca(4));
    const row = await screen.findByRole('link', { name: /Aula 3/ });
    expect(within(row).getByText('Arquivo não encontrado')).toBeInTheDocument();
  });

  it('grupo só de materiais mostra o rótulo e os arquivos', async () => {
    const c = curso();
    c.root.groups.push({
      id: 9,
      name: 'Decks',
      kind: 'so_anexos',
      lessons: [],
      attachments: [{ id: 50, name: 'deck.apkg', kind: 'arquivo', size: 10 }],
      groups: [],
    });
    abrir(c, biblioteca(3));
    const btn = await screen.findByRole('button', { name: /Decks/ });
    expect(btn).toHaveTextContent('só materiais');
    fireEvent.click(btn);
    expect(screen.getByRole('link', { name: /deck\.apkg/ })).toBeInTheDocument();
  });
});

describe('CoursePage: estados', () => {
  it('carregando: esqueleto com texto de status', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });

  it('erro: mensagem e botão para tentar de novo', async () => {
    mockFetch({});
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o curso');
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    const antes = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(antes));
  });

  it('curso sem aulas (só materiais): sem Continuar, mostra os materiais', async () => {
    const c = curso({ percent: 0, totalLessons: 0, completedLessons: 0 });
    c.root.groups = [
      {
        id: 9,
        name: 'Apostilas',
        kind: 'so_anexos',
        lessons: [],
        attachments: [{ id: 50, name: 'livro.pdf', kind: 'pdf', size: 10 }],
        groups: [],
      },
    ];
    abrir(c, []);
    expect(await screen.findByText(/não tem aulas/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Continuar|Começar/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Apostilas/ })).toBeInTheDocument();
  });
});
