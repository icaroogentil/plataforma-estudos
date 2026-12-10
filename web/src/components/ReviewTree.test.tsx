// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { arvoreExemplo, aula, grupo } from './reviewFixtures';
import { ReviewTree } from './ReviewTree';

const toggle = (name: RegExp | string) => screen.getByRole('button', { name });

describe('ReviewTree', () => {
  it('módulos mostram nome e contagens; só-materiais é identificado', () => {
    render(<ReviewTree root={arvoreExemplo()} />);
    expect(toggle(/Módulo A/)).toHaveTextContent('2 aulas');
    expect(toggle(/Módulo A/)).toHaveTextContent('1 material');
    expect(toggle(/Decks/)).toHaveTextContent('só materiais');
    expect(toggle(/Decks/)).toHaveTextContent('2 materiais');
  });

  it('curso pequeno: módulos começam abertos, com aulas, duração e anexos inline', () => {
    render(<ReviewTree root={arvoreExemplo()} />);
    expect(toggle(/Módulo A/)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Aula 10')).toBeInTheDocument();
    expect(screen.getByText('10:00')).toBeInTheDocument();
    expect(screen.getByText('Apostila A.pdf')).toBeInTheDocument();
    expect(screen.getAllByText('Deck 1.apkg').length).toBeGreaterThan(0);
  });

  it('aula ausente e aula com índice no fim são sinalizadas', () => {
    render(<ReviewTree root={arvoreExemplo()} />);
    expect(screen.getByText('arquivo ausente')).toBeInTheDocument();
    expect(screen.getByText(/pode demorar alguns segundos para começar/)).toBeInTheDocument();
  });

  function grande() {
    const lessons = Array.from({ length: 101 }, (_, i) => aula(i + 1));
    return grupo(1, 'C', { groups: [grupo(2, 'Módulo Grande', { lessons }), grupo(3, 'Outro', { lessons: [aula(500)] })] });
  }

  it('curso com mais de 100 aulas: tudo recolhido e conteúdo não montado', () => {
    render(<ReviewTree root={grande()} />);
    expect(toggle(/Módulo Grande/)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Aula 1')).toBeNull();
    expect(screen.queryByText('Aula 500')).toBeNull();
    expect(toggle(/Módulo Grande/)).toHaveTextContent('101 aulas');
  });

  it('abrir e fechar um módulo monta e desmonta o conteúdo', () => {
    render(<ReviewTree root={grande()} />);
    fireEvent.click(toggle(/Outro/));
    expect(screen.getByText('Aula 500')).toBeInTheDocument();
    expect(screen.queryByText('Aula 1')).toBeNull();
    fireEvent.click(toggle(/Outro/));
    expect(screen.queryByText('Aula 500')).toBeNull();
  });

  it('Expandir tudo / Recolher tudo', () => {
    render(<ReviewTree root={grande()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    expect(screen.getByText('Aula 500')).toBeInTheDocument();
    expect(screen.getByText('Aula 101')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
    expect(screen.queryByText('Aula 500')).toBeNull();
  });

  it('subgrupos são recolhidos por padrão e abrem sob demanda', () => {
    const root = grupo(1, 'C', {
      groups: [grupo(2, 'Pai', { groups: [grupo(3, 'Filho', { lessons: [aula(7, { title: 'Aula do filho' })] })] })],
    });
    render(<ReviewTree root={root} />);
    expect(screen.queryByText('Aula do filho')).toBeNull();
    fireEvent.click(toggle(/Filho/));
    expect(screen.getByText('Aula do filho')).toBeInTheDocument();
  });

  it('aulas e anexos direto na raiz aparecem sem módulo', () => {
    const root = grupo(1, 'C', { lessons: [aula(9, { title: 'Aula solta' })] });
    render(<ReviewTree root={root} />);
    expect(screen.getByText('Aula solta')).toBeInTheDocument();
  });
});
