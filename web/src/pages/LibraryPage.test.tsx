// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderRoute } from '../test-utils';
import { LibraryPage } from './LibraryPage';

const idle = { running: false, startedAt: null, finishedAt: null, error: null, result: null };

describe('LibraryPage', () => {
  it('mostra cursos com % e o botão Continuar', async () => {
    mockFetch({
      '/api/library': [
        { id: 1, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 42, totalLessons: 10, completedLessons: 4, continueLessonId: 7 },
        { id: 2, name: 'Curso Novo', status: 'novo', missing: false, percent: 0, totalLessons: 3, completedLessons: 0, continueLessonId: 9 },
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
});
