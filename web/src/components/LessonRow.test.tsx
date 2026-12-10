// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { TreeLessonDto } from '../../../shared/dto';
import { LessonRow } from './LessonRow';

const base: TreeLessonDto = {
  id: 7,
  title: 'Present Perfect',
  durationSec: 512,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
};

function renderRow(over: Partial<TreeLessonDto> = {}, props: { current?: boolean; number?: number; highlight?: string } = {}) {
  return render(
    <MemoryRouter>
      <ul>
        <LessonRow lesson={{ ...base, ...over }} number={props.number ?? 3} current={props.current ?? false} highlight={props.highlight} />
      </ul>
    </MemoryRouter>,
  );
}

describe('LessonRow', () => {
  it('é um link para a aula, com número, título e duração legível', () => {
    renderRow();
    const link = screen.getByRole('link', { name: /Present Perfect/ });
    expect(link).toHaveAttribute('href', '/aula/7');
    expect(link).toHaveTextContent('3');
    const time = screen.getByText('8:32');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', 'PT8M32S');
    expect(time).toHaveAttribute('aria-label', '8 minutos e 32 segundos');
  });

  it('estado por texto oculto: concluída', () => {
    renderRow({ completed: true });
    expect(screen.getByRole('link')).toHaveTextContent('Concluída:');
  });

  it('em andamento: texto com % e barra fina de retomada', () => {
    renderRow({ positionSec: 256 });
    expect(screen.getByRole('link')).toHaveTextContent('Em andamento, 50%:');
    expect(screen.getByText('50% visto')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });

  it('não iniciada: sem texto de estado e sem barra', () => {
    renderRow();
    expect(screen.getByRole('link')).not.toHaveTextContent(/Concluída|andamento|ausente/);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('ausente: aviso em texto, sem duração', () => {
    renderRow({ missing: true, durationSec: null });
    expect(screen.getByRole('link')).toHaveTextContent('Arquivo ausente:');
    expect(screen.getByText('Arquivo não encontrado')).toBeInTheDocument();
  });

  it('aula atual (continuar) ganha o rótulo "Continuar" e a classe de destaque', () => {
    renderRow({}, { current: true });
    expect(screen.getByRole('link').className).toMatch(/lesson-row-current/);
    expect(screen.getByText('Continuar')).toBeInTheDocument();
  });

  it('sem duração conhecida não mostra <time>', () => {
    renderRow({ durationSec: null });
    expect(document.querySelector('time')).toBeNull();
  });

  it('destaca o termo buscado com <mark>, sem acento e sem diferenciar maiúsculas, preservando o título', () => {
    renderRow({ title: 'Introdução à Programação' }, { highlight: 'INTRODUCAO' });
    const marks = document.querySelectorAll('mark');
    expect(Array.from(marks).map((m) => m.textContent)).toEqual(['Introdução']);
    expect(screen.getByRole('link')).toHaveTextContent('Introdução à Programação');
  });

  it('sem termo, não há <mark>', () => {
    renderRow({ title: 'Introdução' }, { highlight: '' });
    expect(document.querySelector('mark')).toBeNull();
  });
});
