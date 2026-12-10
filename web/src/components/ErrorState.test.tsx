// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorState } from './ErrorState';

afterEach(cleanup);

describe('ErrorState', () => {
  it('mostra título e descrição com role=alert', () => {
    render(<ErrorState title="Não foi possível carregar" description="Tente novamente em instantes." />);
    const a = screen.getByRole('alert');
    expect(a).toHaveTextContent('Não foi possível carregar');
    expect(a).toHaveTextContent('Tente novamente em instantes.');
  });

  it('sem onRetry não mostra botão', () => {
    render(<ErrorState title="Ops" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('botão "Tentar de novo" chama onRetry', () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Ops" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('rótulo do botão personalizável e alert={false} troca por status', () => {
    render(<ErrorState title="Vazio" alert={false} retryLabel="Recarregar" onRetry={() => {}} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
  });

  it('título é um heading', () => {
    render(<ErrorState title="Ops" />);
    expect(screen.getByRole('heading', { name: 'Ops' })).toBeInTheDocument();
  });
});
