// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { LibraryCourseDto } from '../../../shared/dto';
import { ContinueHero } from './ContinueHero';

const base: LibraryCourseDto = {
  id: 5, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 39, totalLessons: 365, completedLessons: 142,
  continueLessonId: 77, continueLessonTitle: 'Present Perfect na prática', continueGroupName: 'Módulo 03', lastStudiedAt: new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 3, 12).getTime(),
};
const show = (o: Partial<LibraryCourseDto> = {}) => render(<MemoryRouter><ContinueHero course={{ ...base, ...o }} /></MemoryRouter>);

describe('ContinueHero', () => {
  it('mostra curso · módulo, título da aula, progresso e o tempo desde o último estudo', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Continuar estudando' })).toBeInTheDocument();
    expect(screen.getByText('Curso Exemplo · Módulo 03')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Present Perfect na prática' })).toBeInTheDocument();
    expect(screen.getByText('39% · 142 de 365 aulas')).toBeInTheDocument();
    expect(screen.getByText(/estudado há 3 dias/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuar' })).toHaveAttribute('href', '/aula/77');
  });

  it('sem título da aula, usa "Continuar no <curso>"', () => {
    show({ continueLessonTitle: null, continueGroupName: null });
    expect(screen.getByRole('heading', { name: 'Continuar no Curso Exemplo' })).toBeInTheDocument();
  });

  it('curso não iniciado: botão Começar e sem "estudado"', () => {
    show({ percent: 0, completedLessons: 0, lastStudiedAt: null });
    expect(screen.getByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/aula/77');
    expect(screen.queryByText(/estudado/)).not.toBeInTheDocument();
  });
});
