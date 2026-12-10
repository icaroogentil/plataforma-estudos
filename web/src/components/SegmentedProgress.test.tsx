// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SegmentedProgress } from './SegmentedProgress';

afterEach(cleanup);

const segs = [
  { id: 1, name: 'Módulo 1', total: 10, completed: 10, fraction: 1 },
  { id: 2, name: 'Módulo 2', total: 4, completed: 1, fraction: 0.25 },
  { id: 3, name: 'Módulo 3', total: 6, completed: 0, fraction: 0 },
];

describe('SegmentedProgress', () => {
  it('um segmento por módulo, com flex-grow proporcional ao total de aulas', () => {
    const { container } = render(<SegmentedProgress segments={segs} />);
    const items = container.querySelectorAll('.seg');
    expect(items).toHaveLength(3);
    expect((items[0] as HTMLElement).style.flexGrow).toBe('10');
    expect((items[1] as HTMLElement).style.flexGrow).toBe('4');
  });

  it('preenche cada segmento com scaleX da fração', () => {
    const { container } = render(<SegmentedProgress segments={segs} />);
    const fills = Array.from(container.querySelectorAll<HTMLElement>('.seg-fill')).map((f) => f.style.transform);
    expect(fills).toEqual(['scaleX(1)', 'scaleX(0.25)', 'scaleX(0)']);
  });

  it('tem role=img com rótulo resumindo o progresso', () => {
    render(<SegmentedProgress segments={segs} label="Mapa do curso" />);
    expect(screen.getByRole('img', { name: 'Mapa do curso: 11 de 20 aulas concluídas, 3 módulos' })).toBeInTheDocument();
  });

  it('rótulo padrão e singular', () => {
    render(<SegmentedProgress segments={[segs[1]]} />);
    expect(screen.getByRole('img', { name: 'Progresso por módulo: 1 de 4 aulas concluídas, 1 módulo' })).toBeInTheDocument();
  });

  it('cada segmento leva o nome do módulo em title e marca o atual', () => {
    const { container } = render(<SegmentedProgress segments={segs} currentId={2} />);
    const items = container.querySelectorAll('.seg');
    expect(items[1]).toHaveAttribute('title', 'Módulo 2: 1 de 4 aulas');
    expect(items[1]).toHaveClass('seg-current');
    expect(items[0]).not.toHaveClass('seg-current');
  });

  it('sem segmentos, não renderiza nada', () => {
    const { container } = render(<SegmentedProgress segments={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
