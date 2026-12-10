// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { arvoreExemplo, aula, grupo } from './reviewFixtures';
import { ReviewSummary, summarizeTree } from './ReviewSummary';

describe('summarizeTree', () => {
  it('conta módulos, aulas, materiais, só-materiais, ausentes e duração', () => {
    expect(summarizeTree(arvoreExemplo())).toEqual({
      modules: 2,
      lessons: 3,
      attachments: 3,
      onlyMaterials: 1,
      missing: 1,
      durationSec: 1800,
      partialDuration: false,
    });
  });

  it('marca duração parcial quando alguma aula disponível não tem duração', () => {
    const root = grupo(1, 'C', { groups: [grupo(2, 'M', { lessons: [aula(1), aula(2, { durationSec: null })] })] });
    expect(summarizeTree(root)).toMatchObject({ durationSec: 600, partialDuration: true });
  });
});

describe('ReviewSummary', () => {
  it('mostra cada número com seu rótulo', () => {
    render(<ReviewSummary root={arvoreExemplo()} />);
    const item = (label: string) => screen.getByText(label).closest('div') as HTMLElement;
    expect(within(item('módulos')).getByText('2')).toBeInTheDocument();
    expect(within(item('aulas')).getByText('3')).toBeInTheDocument();
    expect(within(item('materiais')).getByText('3')).toBeInTheDocument();
    expect(within(item('só materiais')).getByText('1')).toBeInTheDocument();
    expect(within(item('aulas ausentes')).getByText('1')).toBeInTheDocument();
    expect(within(item('duração')).getByText('30 min')).toBeInTheDocument();
  });

  it('omite ausentes e só-materiais quando são zero e avisa duração parcial', () => {
    const root = grupo(1, 'C', { groups: [grupo(2, 'M', { lessons: [aula(1), aula(2, { durationSec: null })] })] });
    render(<ReviewSummary root={root} />);
    expect(screen.queryByText('aulas ausentes')).toBeNull();
    expect(screen.queryByText('só materiais')).toBeNull();
    expect(screen.getByText('duração parcial')).toBeInTheDocument();
  });

  it('omite a duração quando nenhuma aula tem duração', () => {
    const root = grupo(1, 'C', { lessons: [aula(1, { durationSec: null })] });
    render(<ReviewSummary root={root} />);
    expect(screen.queryByText('duração')).toBeNull();
    expect(screen.queryByText('duração parcial')).toBeNull();
  });
});
