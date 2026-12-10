// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

afterEach(cleanup);

describe('Skeleton', () => {
  it('é decorativo (aria-hidden) por padrão', () => {
    const { container } = render(<Skeleton />);
    const el = container.querySelector('.skeleton') as HTMLElement;
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveClass('skeleton-block');
  });

  it('aplica dimensões e variantes', () => {
    const { container } = render(<Skeleton variant="text" width="60%" height={20} />);
    const el = container.querySelector('.skeleton') as HTMLElement;
    expect(el).toHaveClass('skeleton-text');
    expect(el.style.width).toBe('60%');
    expect(el.style.height).toBe('20px');
  });

  it('com label vira região de status anunciando o carregamento', () => {
    render(<Skeleton label="Carregando cursos…" />);
    const s = screen.getByRole('status');
    expect(s).toHaveTextContent('Carregando cursos…');
    expect(s).not.toHaveAttribute('aria-hidden');
  });

  it('delayMs vira atraso de animação (evita piscar)', () => {
    const { container } = render(<Skeleton delayMs={150} />);
    expect((container.querySelector('.skeleton') as HTMLElement).style.animationDelay).toBe('150ms');
  });
});
