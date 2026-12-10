// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseTreeDto, LibraryCourseDto, TreeLessonDto } from '../../../shared/dto';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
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
    // O mapa é decorativo: o anúncio é só o da barra de progresso.
    expect(screen.queryByRole('img', { name: /Progresso por módulo/ })).toBeNull();
    expect(document.querySelector('.seg-progress')?.closest('[aria-hidden="true"]')).not.toBeNull();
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

describe('CoursePage: buscar e filtrar', () => {
  /** A: Introdução (feita) e Gramática avançada + anexo; B (aula atual): Vocabulário, Pronúncia. */
  function cursoBusca(): CourseTreeDto {
    const c = curso(
      {},
      {
        a: [
          lesson(1, { title: 'Introdução ao curso', completed: true }),
          lesson(2, { title: 'Gramática avançada' }),
        ],
        b: [lesson(3, { title: 'Vocabulário essencial' }), lesson(4, { title: 'Pronúncia e ritmo' })],
      },
    );
    c.root.groups[0].attachments = [{ id: 60, name: 'Apostila Avançada.pdf', kind: 'pdf', size: 1000 }];
    return c;
  }
  const campo = () => screen.getByRole('searchbox', { name: 'Buscar neste curso' });
  const regiao = () => document.querySelector('.course-toolbar-live') as HTMLElement;
  async function buscar(texto: string) {
    fireEvent.change(campo(), { target: { value: texto } });
    await waitFor(() => expect(regiao()).not.toHaveTextContent(/^$/));
  }
  const linhas = (re: RegExp) => screen.queryAllByRole('link').filter((a) => a.classList.contains('lesson-row') && re.test(a.textContent ?? ''));
  const modulo = (n: string) => screen.queryByRole('button', { name: new RegExp(n) });

  it('filtra pelo título da aula, sem acento e sem maiúsculas, e destaca com <mark>', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('GRAMATICA');
    const link = screen.getByRole('link', { name: /Gramática avançada/ });
    expect(Array.from(link.querySelectorAll('mark')).map((m) => m.textContent)).toEqual(['Gramática']);
    expect(linhas(/Vocabulário/)).toHaveLength(0);
    expect(modulo('Módulo B')).toBeNull();
    expect(regiao()).toHaveTextContent('1 resultado');
  });

  it('acha anexo pelo nome (com acento) e abre o módulo que estava recolhido', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
    await buscar('avancada');
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Apostila Avançada\.pdf/ })).toHaveAttribute('href', '/files/60');
    // título "Gramática avançada" também casa: 2 resultados
    expect(regiao()).toHaveTextContent('2 resultados');
  });

  it('destaca com <mark> o termo no nome dos anexos do módulo e da raiz; sem busca não há <mark>', async () => {
    const c = cursoBusca();
    c.root.attachments = [{ id: 61, name: 'Guia Avançado.pdf', kind: 'pdf', size: 10 }];
    abrir(c, biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    expect(document.querySelector('.att-name mark')).toBeNull();
    await buscar('AVANCA');
    const marcas = Array.from(document.querySelectorAll('.att-name mark')).map((m) => m.textContent);
    expect(marcas).toEqual(['Avança', 'Avança']);
    expect(screen.getByRole('link', { name: /Abrir Guia Avançado\.pdf \(abre em nova aba\)/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir Apostila Avançada\.pdf \(abre em nova aba\)/ })).toBeInTheDocument();
  });

  it('módulos abrem durante a busca sem tocar no salvo; ao limpar volta ao estado anterior', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
    await buscar('v'); // casa em A (Gramática avançada) e em B (Vocabulário)
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'true');
    expect(modulo('Módulo B')).toHaveAttribute('aria-expanded', 'true');
    expect(localStorage.getItem('estudos.abertos.5')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
    expect(modulo('Módulo B')).toHaveAttribute('aria-expanded', 'true');
    expect(localStorage.getItem('estudos.abertos.5')).toBeNull();
  });

  it('recolher um módulo durante a busca vale só para a busca e não é salvo', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('v');
    fireEvent.click(modulo('Módulo A') as HTMLElement);
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem('estudos.abertos.5')).toBeNull();
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
  });

  it('o cabeçalho continua calculado sobre a árvore completa, e Continuar não muda', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('ritmo');
    expect(screen.getByText('25% · 1 de 4 aulas')).toBeInTheDocument();
    expect(screen.getByText('Faltam 1 h 30 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Continuar/ })).toHaveAttribute('href', '/aula/3');
  });

  it('Esc no campo limpa a busca e a lista completa volta', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('ritmo');
    expect(linhas(/Vocabulário/)).toHaveLength(0);
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(campo()).toHaveValue('');
    await waitFor(() => expect(linhas(/Vocabulário/)).toHaveLength(1));
    expect(regiao()).toHaveTextContent('');
  });

  it('nenhum resultado: mensagem com o termo, aviso na região viva e "Limpar filtros"', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('zzz');
    expect(regiao()).toHaveTextContent('Nenhum resultado para “zzz”');
    expect(screen.getByText(/Nenhum resultado/, { selector: '.course-empty *, .course-empty' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Módulo/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(campo()).toHaveValue('');
    expect(await screen.findByRole('button', { name: /Módulo B/ })).toBeInTheDocument();
  });

  it('"Ocultar concluídas" esconde as concluídas, persiste por curso e sobrevive a recarregar', async () => {
    const view = abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    fireEvent.click(modulo('Módulo A') as HTMLElement);
    expect(screen.getByRole('link', { name: /Introdução ao curso/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Ocultar concluídas' }));
    expect(screen.queryByRole('link', { name: /Introdução ao curso/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Gramática/ })).toBeInTheDocument();
    expect(localStorage.getItem('estudos.ocultarConcluidas.5')).toBe('true');
    // sem texto, nada de contagem de resultados
    expect(regiao()).toHaveTextContent('');
    view.unmount();

    abrir(cursoBusca(), biblioteca(3));
    expect(await screen.findByRole('switch', { name: 'Ocultar concluídas' })).toBeChecked();
    expect(screen.queryByRole('link', { name: /Introdução ao curso/ })).toBeNull();
  });

  it('tudo concluído com "Ocultar concluídas": estado vazio com "Limpar filtros" que desliga o filtro', async () => {
    localStorage.setItem('estudos.ocultarConcluidas.5', 'true');
    const c = curso({ percent: 100, completedLessons: 4 }, { a: [lesson(1, { completed: true })], b: [lesson(3, { completed: true })] });
    abrir(c, biblioteca(null));
    fireEvent.click(await screen.findByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByRole('switch', { name: 'Ocultar concluídas' })).not.toBeChecked();
    expect(localStorage.getItem('estudos.ocultarConcluidas.5')).toBe('false');
    expect(screen.getByRole('button', { name: /Módulo A/ })).toBeInTheDocument();
  });

  it('Expandir tudo abre todos os módulos e salva; Recolher tudo fecha e salva', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'true');
    expect(JSON.parse(localStorage.getItem('estudos.abertos.5') as string).sort()).toEqual([2, 3]);
    fireEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
    expect(modulo('Módulo A')).toHaveAttribute('aria-expanded', 'false');
    expect(modulo('Módulo B')).toHaveAttribute('aria-expanded', 'false');
    expect(JSON.parse(localStorage.getItem('estudos.abertos.5') as string)).toEqual([]);
  });

  it('Expandir tudo inclui submódulos', async () => {
    const c = cursoBusca();
    c.root.groups[1].groups = [{ id: 7, name: 'Sub B1', kind: 'normal', lessons: [lesson(8, { title: 'Aula do sub' })], attachments: [], groups: [] }];
    abrir(c, biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    expect(JSON.parse(localStorage.getItem('estudos.abertos.5') as string).sort()).toEqual([2, 3, 7]);
    expect(screen.getByRole('link', { name: /Aula do sub/ })).toBeInTheDocument();
  });

  it('número da aula continua o da posição no módulo, mesmo filtrada', async () => {
    abrir(cursoBusca(), biblioteca(3));
    await screen.findByRole('searchbox', { name: 'Buscar neste curso' });
    await buscar('ritmo');
    expect(screen.getByRole('link', { name: /Pronúncia/ })).toHaveTextContent(/^2/);
  });
});

describe('CoursePage: troca de curso', () => {
  it('o estado (busca, filtros, módulos abertos) não vaza de um curso para o outro', async () => {
    const outro = { ...curso(), id: 6, name: 'Outro Curso' };
    mockFetch({ '/api/courses/5': curso(), '/api/courses/6': outro, '/api/library': biblioteca(3) });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // curso 6 já em cache: a troca é instantânea (sem passar pelo esqueleto), o caso em que o estado vazaria
    client.setQueryData(['course', 6], outro);
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/curso/5']}>
          <Link to="/curso/6">ir para o outro</Link>
          <Routes>
            <Route path="/curso/:id" element={<CoursePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole('heading', { level: 1, name: 'Curso Exemplo' });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Buscar neste curso' }), { target: { value: 'Aula' } });
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('searchbox')).toHaveValue('Aula');

    fireEvent.click(screen.getByRole('link', { name: 'ir para o outro' }));
    await screen.findByRole('heading', { level: 1, name: 'Outro Curso' });
    expect(await screen.findByRole('searchbox', { name: 'Buscar neste curso' })).toHaveValue('');
    expect(screen.getByRole('switch')).not.toBeChecked();

    // alternar um módulo no curso 6 grava só em abertos.6
    const antes5 = localStorage.getItem('estudos.abertos.5');
    const botao = screen.getAllByRole('button', { expanded: true })[0] ?? screen.getAllByRole('button', { expanded: false })[0]!;
    fireEvent.click(botao);
    expect(localStorage.getItem('estudos.abertos.6')).not.toBeNull();
    expect(localStorage.getItem('estudos.abertos.5')).toBe(antes5);
  });
});
