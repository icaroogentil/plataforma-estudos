// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, buttonClassName } from './Button';

afterEach(cleanup);

describe('Button', () => {
  it('é primário e de tamanho médio por padrão, com type=button', () => {
    render(<Button>Continuar</Button>);
    const b = screen.getByRole('button', { name: 'Continuar' });
    expect(b).toHaveClass('btn', 'btn-primary', 'btn-md');
    expect(b).toHaveAttribute('type', 'button');
  });

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)('aplica a variante %s', (variant) => {
    render(<Button variant={variant}>X</Button>);
    expect(screen.getByRole('button')).toHaveClass(`btn-${variant}`);
  });

  it('aceita tamanho sm e ícone, e largura total', () => {
    render(<Button size="sm" block>X</Button>);
    expect(screen.getByRole('button')).toHaveClass('btn-sm', 'btn-block');
  });

  it('dispara onClick', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Ok</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('carregando: desabilita, marca aria-busy, troca o rótulo e não dispara clique', () => {
    const onClick = vi.fn();
    render(<Button loading loadingLabel="Confirmando…" onClick={onClick}>Confirmar</Button>);
    const b = screen.getByRole('button', { name: /Confirmando…/ });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Confirmar')).not.toBeInTheDocument();
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('carregando sem loadingLabel mantém os filhos', () => {
    render(<Button loading>Salvar</Button>);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('mostra ícone à esquerda', () => {
    const { container } = render(<Button icon="refresh">Atualizar</Button>);
    expect(container.querySelector('[data-icon="refresh"]')).toBeInTheDocument();
  });

  it('buttonClassName serve para links', () => {
    render(<a href="/x" className={buttonClassName({ variant: 'secondary' })}>Ver</a>);
    expect(screen.getByRole('link', { name: 'Ver' })).toHaveClass('btn', 'btn-secondary', 'btn-md');
  });
});
