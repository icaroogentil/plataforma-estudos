// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Banner } from './Banner';

afterEach(cleanup);

describe('Banner', () => {
  it('info e warn usam role=status', () => {
    const { rerender } = render(<Banner tone="info">Curso novo</Banner>);
    expect(screen.getByRole('status')).toHaveTextContent('Curso novo');
    rerender(<Banner tone="warn">Cuidado</Banner>);
    expect(screen.getByRole('status')).toHaveClass('banner-warn');
  });

  it('danger usa role=alert', () => {
    render(<Banner tone="danger">Pasta não encontrada</Banner>);
    expect(screen.getByRole('alert')).toHaveClass('banner-danger');
  });

  it('é info por padrão', () => {
    render(<Banner>Oi</Banner>);
    expect(screen.getByRole('status')).toHaveClass('banner-info');
  });

  it('mostra ícone por tom', () => {
    const { container, rerender } = render(<Banner tone="info">a</Banner>);
    expect(container.querySelector('[data-icon="info"]')).toBeInTheDocument();
    rerender(<Banner tone="danger">a</Banner>);
    expect(container.querySelector('[data-icon="alert-triangle"]')).toBeInTheDocument();
  });

  it('renderiza a ação opcional', () => {
    render(<Banner action={<button type="button">Atualizar</button>}>Texto</Banner>);
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeInTheDocument();
  });

  it('sem onDismiss não há botão de fechar', () => {
    render(<Banner>Texto</Banner>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('com onDismiss, o botão Dispensar chama o callback', () => {
    const onDismiss = vi.fn();
    render(<Banner onDismiss={onDismiss}>Texto</Banner>);
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
