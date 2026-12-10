// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LibraryCourseDto } from '../../../shared/dto';
import { mockFetch, mockFetchQueue, renderRoute } from '../test-utils';
import { LibraryPage } from './LibraryPage';

const extra = { continueLessonTitle: null, continueGroupName: null, lastStudiedAt: null };
const idle = { running: false, startedAt: null, finishedAt: null, error: null, result: null };

describe('LibraryPage', () => {
  it('mostra cursos com % e o botão Continuar', async () => {
    mockFetch({
      '/api/library': [
        { id: 1, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 42, totalLessons: 10, completedLessons: 4, continueLessonId: 7, ...extra, continueGroupName: 'Módulo 1' },
        { id: 2, name: 'Curso Novo', status: 'novo', missing: false, percent: 0, totalLessons: 3, completedLessons: 0, continueLessonId: 9, ...extra },
      ],
      '/api/scan': idle,
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Curso Exemplo')).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Continuar' });
    expect(links[0]).toHaveAttribute('href', '/aula/7');
    expect(screen.getByRole('link', { name: 'Novo' })).toHaveAttribute('href', '/revisao/2');
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled();
  });

  it('mostra avisos e informações da última varredura', async () => {
    mockFetch({
      '/api/library': [],
      '/api/scan': {
        ...idle,
        finishedAt: 1,
        result: { courses: 0, newCourses: 0, warnings: ['Curso X: 2 aula(s) sem duração medida'], info: ['Curso X: bitrate médio 900 kbps, máximo 1500 kbps'] },
      },
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText(/sem duração medida/)).toBeInTheDocument();
    expect(screen.getByText(/bitrate médio 900 kbps/)).toBeInTheDocument();
  });

  it('desabilita o botão enquanto varre', async () => {
    mockFetch({ '/api/library': [], '/api/scan': { ...idle, running: true, startedAt: 1 } });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByRole('button', { name: 'Atualizando…' })).toBeDisabled();
  });

  it('recarrega a biblioteca quando a varredura termina sem o front ver running=true', async () => {
    const course = (id: number, name: string) => ({ id, name, status: 'confirmado', missing: false, percent: 0, totalLessons: 1, completedLessons: 0, continueLessonId: null, ...extra });
    mockFetchQueue({
      '/api/library': [[course(1, 'Curso Antigo')], [course(1, 'Curso Antigo'), course(2, 'Curso Recém-chegado')]],
      '/api/scan': [{ ...idle, finishedAt: 1 }, { ...idle, finishedAt: 2 }],
      'POST /api/scan': [{ started: true }],
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Curso Antigo')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Atualizar' }));
    expect(await screen.findByText('Curso Recém-chegado')).toBeInTheDocument();
  });

  const dto = (o: Partial<LibraryCourseDto> & { id: number }): LibraryCourseDto => ({
    name: `Curso ${o.id}`, status: 'confirmado', missing: false, percent: 0, totalLessons: 10, completedLessons: 0,
    continueLessonId: 100 + o.id, continueLessonTitle: null, continueGroupName: null, lastStudiedAt: null, ...o,
  });

  it('bloco Continuar: primeiro curso em andamento, com aula, módulo e "estudado há"', async () => {
    mockFetch({
      '/api/library': [
        dto({ id: 1, name: 'Curso Concluído', percent: 100, lastStudiedAt: Date.now() }),
        dto({ id: 2, name: 'Curso Recente', percent: 20, lastStudiedAt: Date.now() - 86_400_000, continueLessonTitle: 'Aula Recente', continueGroupName: 'Módulo 2' }),
        dto({ id: 3, name: 'Curso Antigo', percent: 50, lastStudiedAt: Date.now() - 20 * 86_400_000, continueLessonTitle: 'Aula Antiga' }),
      ],
      '/api/scan': idle,
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByRole('heading', { name: 'Continuar estudando' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aula Recente' })).toBeInTheDocument();
    expect(screen.getByText('Curso Recente · Módulo 2')).toBeInTheDocument();
    expect(screen.getByText(/estudado ontem/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Aula Antiga' })).not.toBeInTheDocument();
  });

  it('bloco Continuar: sem em andamento, usa o primeiro não iniciado; sem nenhum, não aparece', async () => {
    mockFetch({ '/api/library': [dto({ id: 1, name: 'Curso Ausente', missing: true }), dto({ id: 2, name: 'Curso Parado', continueLessonTitle: 'Primeira aula' })], '/api/scan': idle });
    const { unmount } = renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByRole('heading', { name: 'Primeira aula' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Começar' })[0]).toHaveAttribute('href', '/aula/102');
    unmount();

    mockFetch({ '/api/library': [dto({ id: 1, name: 'Só Concluído', percent: 100, lastStudiedAt: 1 })], '/api/scan': idle });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Só Concluído')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Continuar estudando' })).not.toBeInTheDocument();
  });

  it('não reordena: mantém a ordem devolvida pela API', async () => {
    mockFetch({ '/api/library': [dto({ id: 1, name: 'Zeta', percent: 10, lastStudiedAt: 2 }), dto({ id: 2, name: 'Alfa' })], '/api/scan': idle });
    const { container } = renderRoute(<LibraryPage />, '/', '/');
    await screen.findByRole('heading', { name: 'Seus cursos (2)' });
    const nomes = [...container.querySelectorAll('.course-card h3')].map((h) => h.textContent);
    expect(nomes).toEqual(['Zeta', 'Alfa']);
  });

  it('estado vazio com dica', async () => {
    mockFetch({ '/api/library': [], '/api/scan': idle });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Nenhum curso encontrado na pasta configurada')).toBeInTheDocument();
    expect(screen.getByText(/toque em Atualizar/)).toBeInTheDocument();
  });

  it('mostra esqueleto enquanto carrega', () => {
    mockFetch({ '/api/library': [], '/api/scan': idle });
    renderRoute(<LibraryPage />, '/', '/');
    expect(screen.getByText('Carregando cursos…')).toBeInTheDocument();
  });

  it('erro de carregamento tem nova tentativa que refaz a consulta', async () => {
    const ok = [dto({ id: 1, name: 'Curso Voltou' })];
    // sem rota de /api/library o mock devolve 404; depois passa a responder
    mockFetch({ '/api/scan': idle });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Não foi possível carregar a biblioteca')).toBeInTheDocument();
    mockFetch({ '/api/library': ok, '/api/scan': idle });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect((await screen.findAllByText('Curso Voltou')).length).toBeGreaterThan(0);
  });

  it('avisos da varredura ficam recolhidos por padrão', async () => {
    mockFetch({
      '/api/library': [],
      '/api/scan': { ...idle, finishedAt: Date.now(), result: { courses: 0, newCourses: 0, warnings: ['Curso X: aviso técnico'], info: [] } },
    });
    renderRoute(<LibraryPage />, '/', '/');
    const resumo = await screen.findByText('1 aviso');
    expect(resumo.closest('details')).not.toHaveAttribute('open');
  });

  it('mostra falha da varredura em banner de perigo', async () => {
    mockFetch({ '/api/library': [], '/api/scan': { ...idle, finishedAt: 1, error: 'sem permissão' } });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText(/A varredura falhou: sem permissão/)).toBeInTheDocument();
  });
});
