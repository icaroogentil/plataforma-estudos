// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderRoute } from '../test-utils';
import { CoursePage } from './CoursePage';

describe('CoursePage', () => {
  it('mostra a % do curso e as aulas', async () => {
    mockFetch({
      '/api/courses/5': {
        id: 5,
        name: 'Curso Exemplo',
        status: 'confirmado',
        missing: false,
        percent: 50,
        totalLessons: 2,
        completedLessons: 1,
        warnings: [],
        root: {
          id: 1,
          name: 'Curso Exemplo',
          kind: 'normal',
          lessons: [
            { id: 1, title: 'Primeira', durationSec: 60, positionSec: 0, completed: true, missing: false, warnings: [] },
            { id: 2, title: 'Segunda', durationSec: 60, positionSec: 0, completed: false, missing: false, warnings: [] },
          ],
          attachments: [],
          groups: [],
        },
      },
    });
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(await screen.findByRole('heading', { name: 'Curso Exemplo' })).toBeInTheDocument();
    expect(screen.getByText(/50% concluído \(1\/2 aulas\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Segunda/ })).toHaveAttribute('href', '/aula/2');
  });

  it('mostra erro quando o curso não carrega', async () => {
    mockFetch({});
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o curso.');
  });
});
