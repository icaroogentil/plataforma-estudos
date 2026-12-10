// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar';

afterEach(cleanup);

describe('ProgressBar', () => {
  it('expõe valores e texto em português', () => {
    render(<ProgressBar percent={42} label="Progresso de Curso" />);
    const bar = screen.getByRole('progressbar', { name: 'Progresso de Curso' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '42% concluído');
  });

  it('rótulo padrão "Progresso"', () => {
    render(<ProgressBar percent={10} />);
    expect(screen.getByRole('progressbar', { name: 'Progresso' })).toBeInTheDocument();
  });

  it('aceita valueText personalizado', () => {
    render(<ProgressBar percent={39} valueText="39%, 142 de 365 aulas" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '39%, 142 de 365 aulas');
  });

  it.each([
    [-10, '0', 'scaleX(0)'],
    [0, '0', 'scaleX(0)'],
    [100, '100', 'scaleX(1)'],
    [250, '100', 'scaleX(1)'],
    [Number.NaN, '0', 'scaleX(0)'],
    [33.4, '33', 'scaleX(0.334)'],
  ])('limita %s ao intervalo 0–100', (percent, now, transform) => {
    const { container } = render(<ProgressBar percent={percent} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', now);
    expect((container.querySelector('.progress-fill') as HTMLElement).style.transform).toBe(transform);
  });

  it('anima por transform, sem width', () => {
    const { container } = render(<ProgressBar percent={50} />);
    expect((container.querySelector('.progress-fill') as HTMLElement).style.width).toBe('');
  });

  it('tamanhos sm, md (padrão) e lg', () => {
    const { rerender } = render(<ProgressBar percent={1} />);
    expect(screen.getByRole('progressbar')).toHaveClass('progress-md');
    rerender(<ProgressBar percent={1} size="sm" />);
    expect(screen.getByRole('progressbar')).toHaveClass('progress-sm');
    rerender(<ProgressBar percent={1} size="lg" />);
    expect(screen.getByRole('progressbar')).toHaveClass('progress-lg');
  });
});
