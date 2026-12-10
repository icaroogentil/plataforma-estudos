// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { LibraryCourseDto } from '../../../shared/dto';
import { CourseCard } from './CourseCard';

const base: LibraryCourseDto = {
  id: 5, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 39, totalLessons: 365, completedLessons: 142,
  continueLessonId: 77, continueLessonTitle: 'Aula 12', continueGroupName: 'Módulo 03', lastStudiedAt: 1,
};
const show = (o: Partial<LibraryCourseDto> = {}) => render(<MemoryRouter><CourseCard course={{ ...base, ...o }} /></MemoryRouter>);

describe('CourseCard', () => {
  it('em andamento: % , "X de Y aulas", barra e ação Continuar', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Curso Exemplo' })).toBeInTheDocument();
    expect(screen.getByText('39%')).toBeInTheDocument();
    expect(screen.getByText('142 de 365 aulas')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progresso de Curso Exemplo' })).toHaveAttribute('aria-valuetext', '39%, 142 de 365 aulas');
    expect(screen.getByRole('link', { name: 'Continuar' })).toHaveAttribute('href', '/aula/77');
    expect(screen.getByRole('link', { name: 'Ver curso' })).toHaveAttribute('href', '/curso/5');
    expect(screen.queryByText('Novo')).not.toBeInTheDocument();
    expect(screen.queryByText('Concluído')).not.toBeInTheDocument();
  });

  it('não iniciado: Começar', () => {
    show({ percent: 0, completedLessons: 0, lastStudiedAt: null });
    expect(screen.getByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/aula/77');
  });

  it('novo: selo Novo (link para a revisão) e ação Revisar', () => {
    show({ status: 'novo', percent: 0, completedLessons: 0, lastStudiedAt: null });
    expect(screen.getByRole('link', { name: 'Novo' })).toHaveAttribute('href', '/revisao/5');
    expect(screen.getByRole('link', { name: 'Revisar' })).toHaveAttribute('href', '/revisao/5');
    expect(screen.queryByRole('link', { name: 'Continuar' })).not.toBeInTheDocument();
  });

  it('concluído: selo Concluído e Rever curso, sem Continuar', () => {
    show({ percent: 100, completedLessons: 365 });
    expect(screen.getByText('Concluído')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rever curso' })).toHaveAttribute('href', '/curso/5');
    expect(screen.queryByRole('link', { name: 'Continuar' })).not.toBeInTheDocument();
  });

  it('pasta ausente: selo de perigo, sem Continuar, mas o curso continua acessível', () => {
    const { container } = show({ missing: true });
    expect(screen.getByText('Pasta não encontrada')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continuar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver curso' })).toHaveAttribute('href', '/curso/5');
    expect(container.querySelector('.course-card')).toHaveClass('is-missing');
  });

  it('capa gerada: iniciais, decorativa e estável', () => {
    const { container } = show();
    const capa = container.querySelector('.course-cover')!;
    expect(capa).toHaveTextContent('E');
    expect(capa).toHaveAttribute('aria-hidden', 'true');
    const idx = capa.getAttribute('data-cover');
    expect(idx).toMatch(/^[0-5]$/);
  });
});
