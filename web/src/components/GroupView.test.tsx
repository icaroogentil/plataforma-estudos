// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { TreeGroupDto } from '../../../shared/dto';
import { GroupView } from './GroupView';

const lesson = (id: number, over: Partial<TreeGroupDto['lessons'][number]> = {}) => ({
  id,
  title: `Aula ${id}`,
  durationSec: 600,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
  ...over,
});

const root: TreeGroupDto = {
  id: 1,
  name: 'Curso',
  kind: 'normal',
  lessons: [],
  attachments: [],
  groups: [
    {
      id: 2,
      name: 'Módulo 01',
      kind: 'normal',
      lessons: [lesson(1, { completed: true }), lesson(2, { positionSec: 300 }), lesson(3, { missing: true })],
      attachments: [{ id: 9, name: 'Pacote.apkg', kind: 'arquivo', size: 10 }],
      groups: [],
    },
    { id: 3, name: 'Semana 1', kind: 'so_anexos', lessons: [], attachments: [], groups: [] },
  ],
};

describe('GroupView', () => {
  it('mostra o estado de cada aula e os materiais do grupo', () => {
    render(
      <MemoryRouter>
        <GroupView group={root} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('concluída')).toBeInTheDocument();
    expect(screen.getByLabelText('não iniciada')).toBeInTheDocument();
    expect(screen.getByLabelText('ausente')).toBeInTheDocument();
    expect(screen.getByText('arquivo ausente')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Aula 2/ })).toHaveAttribute('href', '/aula/2');
    expect(screen.getByRole('link', { name: /Pacote\.apkg/ })).toBeInTheDocument();
    expect(screen.getByText(/Semana 1/)).toHaveTextContent('só materiais');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });
});
