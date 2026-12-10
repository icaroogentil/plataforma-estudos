// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { indexTree, filterTree, type TreeIndex } from '../courseTree';
import { ModuleSection } from './ModuleSection';

const lesson = (id: number, over: Partial<TreeLessonDto> = {}): TreeLessonDto => ({
  id,
  title: `Aula ${id}`,
  durationSec: 600,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
  ...over,
});

const modulo: TreeGroupDto = {
  id: 2,
  name: 'Módulo 01',
  kind: 'normal',
  lessons: [lesson(1, { completed: true }), lesson(2), lesson(3, { missing: true })],
  attachments: [{ id: 9, name: 'Apostila.pdf', kind: 'pdf', size: 1000 }],
  groups: [{ id: 4, name: 'Submódulo 01.1', kind: 'normal', lessons: [lesson(5)], attachments: [], groups: [] }],
};

function Harness({
  group,
  inicial = [],
  current,
  highlight,
  index,
}: {
  group: TreeGroupDto;
  inicial?: number[];
  current?: number;
  highlight?: string;
  index?: TreeIndex;
}) {
  const [abertos, setAbertos] = useState<number[]>(inicial);
  return (
    <MemoryRouter>
      <ModuleSection
        group={group}
        isOpen={(id) => abertos.includes(id)}
        onToggle={(id) => setAbertos((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))}
        currentLessonId={current}
        highlight={highlight}
        index={index}
      />
    </MemoryRouter>
  );
}

describe('ModuleSection', () => {
  it('cabeçalho: nome, contagem "x de y aulas", restante e barra fina; colapsado não monta as linhas', () => {
    render(<Harness group={modulo} />);
    const btn = screen.getByRole('button', { name: /Módulo 01/ });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { level: 3 })).toContainElement(btn);
    expect(btn).toHaveTextContent('1 de 3 aulas');
    expect(btn).toHaveTextContent('faltam 20 min');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('Apostila.pdf')).toBeNull();
  });

  it('expandir (clique) monta aulas, materiais e submódulo (recolhido); recolher remove', () => {
    render(<Harness group={modulo} />);
    const btn = screen.getByRole('button', { name: /Módulo 01/ });
    fireEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Aula 2/ })).toHaveAttribute('href', '/aula/2');
    expect(screen.getByRole('link', { name: /Apostila\.pdf/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submódulo 01.1/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /Aula 5/ })).toBeNull();
    fireEvent.click(btn);
    expect(screen.queryByRole('link', { name: /Aula 2/ })).toBeNull();
  });

  it('o botão aponta para o corpo (aria-controls) e a seção tem id m-<id>', () => {
    const { container } = render(<Harness group={modulo} inicial={[2]} />);
    expect(container.querySelector('#m-2')).not.toBeNull();
    const btn = screen.getByRole('button', { name: /Módulo 01/ });
    const body = document.getElementById(btn.getAttribute('aria-controls') as string);
    expect(body).toContainElement(screen.getByRole('link', { name: /Aula 1/ }));
  });

  it('submódulo expande de forma independente', () => {
    render(<Harness group={modulo} inicial={[2]} />);
    fireEvent.click(screen.getByRole('button', { name: /Submódulo 01.1/ }));
    expect(screen.getByRole('link', { name: /Aula 5/ })).toBeInTheDocument();
  });

  it('módulo completo mostra "concluído" no lugar do restante', () => {
    const feito: TreeGroupDto = { ...modulo, lessons: [lesson(1, { completed: true })], groups: [], attachments: [] };
    render(<Harness group={feito} />);
    expect(screen.getByRole('button')).toHaveTextContent('1 de 1 aulas');
    expect(screen.getByRole('button')).toHaveTextContent('Concluído');
  });

  it('restante omitido se alguma duração é desconhecida', () => {
    const g: TreeGroupDto = { ...modulo, lessons: [lesson(1, { durationSec: null })], groups: [] };
    render(<Harness group={g} />);
    expect(screen.getByRole('button')).not.toHaveTextContent('faltam');
  });

  it('so_anexos: rótulo "só materiais", sem contagem de aulas e só os materiais ao abrir', () => {
    const anexos: TreeGroupDto = {
      id: 8,
      name: 'Decks',
      kind: 'so_anexos',
      lessons: [],
      attachments: [
        { id: 10, name: 'a.apkg', kind: 'arquivo', size: 10 },
        { id: 11, name: 'b.apkg', kind: 'arquivo', size: 10 },
      ],
      groups: [],
    };
    render(<Harness group={anexos} />);
    const btn = screen.getByRole('button', { name: /Decks/ });
    expect(btn).toHaveTextContent('só materiais');
    expect(btn).toHaveTextContent('2 arquivos');
    expect(btn).not.toHaveTextContent('aulas');
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByRole('link', { name: /a\.apkg/ })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /aulas/i })).toBeNull();
  });

  it('destaca como atual só a aula pedida', () => {
    render(<Harness group={modulo} inicial={[2]} current={2} />);
    expect(screen.getByRole('link', { name: /Aula 2/ }).className).toMatch(/lesson-row-current/);
    expect(screen.getByRole('link', { name: /Aula 1/ }).className).not.toMatch(/lesson-row-current/);
  });

  it('com a árvore filtrada, números e contagens continuam os do módulo completo (index)', () => {
    const raiz: TreeGroupDto = { id: 1, name: 'raiz', kind: 'normal', lessons: [], attachments: [], groups: [modulo] };
    const filtrada = filterTree(raiz, { texto: 'Aula 2', ocultarConcluidas: false }).groups[0];
    render(<Harness group={filtrada} inicial={[2]} index={indexTree(raiz)} />);
    // sem o index seria "0 de 1 aulas"; a aula 2 continua sendo a 2ª do módulo
    expect(screen.getByRole('button', { name: /Módulo 01/ })).toHaveTextContent('1 de 3 aulas');
    expect(screen.getByRole('link', { name: /Aula 2/ })).toHaveTextContent(/^2/);
  });

  it('destaca o termo nos títulos das aulas dos módulos aninhados', () => {
    render(<Harness group={modulo} inicial={[2, 4]} highlight="aula" />);
    const marks = Array.from(document.querySelectorAll('mark')).map((m) => m.textContent);
    expect(marks).toEqual(['Aula', 'Aula', 'Aula', 'Aula']);
  });

  it('propaga o termo da busca aos materiais do módulo, destacando o nome do anexo', () => {
    const { container, rerender } = render(<Harness group={modulo} inicial={[2]} highlight="APOSTILA" />);
    expect(Array.from(container.querySelectorAll('.att-name mark')).map((m) => m.textContent)).toEqual(['Apostila']);
    expect(screen.getByRole('link', { name: /Abrir Apostila\.pdf \(abre em nova aba\)/ })).toBeInTheDocument();
    rerender(<Harness group={modulo} inicial={[2]} />);
    expect(container.querySelector('.att-name mark')).toBeNull();
  });
});
