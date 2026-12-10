// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseTreeDto, TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { CourseOutline } from './CourseOutline';

const l = (id: number, o: Partial<TreeLessonDto> = {}): TreeLessonDto => ({
  id, title: `Aula ${id}`, durationSec: 60, positionSec: 0, completed: false, missing: false, warnings: [], ...o,
});
const root: TreeGroupDto = {
  id: 1, name: 'Curso Exemplo', kind: 'normal', attachments: [], lessons: [],
  groups: [
    { id: 10, name: 'Módulo 01', kind: 'normal', attachments: [], groups: [], lessons: [l(1, { completed: true }), l(2), l(3)] },
    { id: 20, name: 'Módulo 02', kind: 'normal', attachments: [], groups: [], lessons: [l(4), l(5)] },
  ],
};
const course: CourseTreeDto = {
  id: 5, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 20, totalLessons: 5, completedLessons: 1, warnings: [], root,
};

function matchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: () => {}, removeEventListener: () => {} })));
}
const montar = (currentLessonId = 2, tree = course) =>
  render(
    <MemoryRouter>
      <CourseOutline course={tree} currentLessonId={currentLessonId} />
    </MemoryRouter>,
  );

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

describe('CourseOutline (desktop)', () => {
  beforeEach(() => matchMedia(true));

  it('marca a aula atual com aria-current e abre o módulo dela', () => {
    montar(2);
    const atual = screen.getByRole('link', { name: /Aula 2/ });
    expect(atual).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Aula 3/ })).toBeVisible();
    // Módulo 02 está fechado (details sem open)
    expect(screen.getByText('Módulo 02').closest('details')).not.toHaveAttribute('open');
  });

  it('rola até a aula atual ao montar', () => {
    montar(2);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  });

  it('mostra o nome do curso, o progresso e o mapa por módulo', () => {
    montar(2);
    expect(screen.getByText('Curso Exemplo')).toBeInTheDocument();
    expect(screen.getByText(/20%/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /2 módulos/ })).toBeInTheDocument();
  });

  it('recolhe e reabre a lateral', () => {
    montar(2);
    const toggle = screen.getByRole('button', { name: 'Recolher conteúdo do curso' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    const aberto = screen.getByRole('button', { name: 'Mostrar conteúdo do curso' });
    expect(aberto).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /Aula 2/ })).toBeNull();
    fireEvent.click(aberto);
    expect(screen.getByRole('link', { name: /Aula 2/ })).toHaveAttribute('aria-current', 'page');
  });
});

describe('CourseOutline (celular)', () => {
  beforeEach(() => matchMedia(false));

  it('lista só as aulas do módulo atual em "Neste módulo"', () => {
    montar(2);
    const sec = screen.getByRole('region', { name: 'Neste módulo' });
    const links = within(sec).getAllByRole('link');
    const nomes = links.map((a) => a.textContent);
    expect(nomes.some((n) => /Aula 1/.test(n ?? ''))).toBe(true);
    expect(nomes.some((n) => /Aula 3/.test(n ?? ''))).toBe(true);
    expect(nomes.some((n) => /Aula 4/.test(n ?? ''))).toBe(false);
    expect(within(sec).getByRole('link', { name: /Aula 2/ })).toHaveAttribute('aria-current', 'page');
  });

  it('link para o curso completo aponta para a âncora do módulo', () => {
    montar(2);
    expect(screen.getByRole('link', { name: /Ver todos os módulos/ })).toHaveAttribute('href', '/curso/5#m-10');
  });

  it('com mais de 10 aulas mostra só as próximas à atual e "Ver todas as N"', () => {
    const many: TreeGroupDto = {
      ...root,
      groups: [{ id: 10, name: 'Módulo 01', kind: 'normal', attachments: [], groups: [], lessons: Array.from({ length: 30 }, (_, i) => l(i + 1)) }],
    };
    montar(15, { ...course, root: many });
    const sec = screen.getByRole('region', { name: 'Neste módulo' });
    expect(within(sec).getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/aula/'))).toHaveLength(10);
    expect(within(sec).getByRole('link', { name: /Aula 15/ })).toBeInTheDocument();
    expect(within(sec).getByRole('button', { name: 'Ver todas as 30' })).toBeInTheDocument();
  });
});
