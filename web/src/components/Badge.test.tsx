// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge } from './Badge';

afterEach(cleanup);

describe('Badge', () => {
  it('é neutro por padrão', () => {
    render(<Badge>Materiais</Badge>);
    expect(screen.getByText('Materiais').closest('.badge-ui')).toHaveClass('badge-neutral');
  });

  it.each(['neutral', 'accent', 'warn', 'danger', 'info'] as const)('tom %s', (tone) => {
    render(<Badge tone={tone}>T</Badge>);
    expect(screen.getByText('T').closest('.badge-ui')).toHaveClass(`badge-${tone}`);
  });

  it('renderiza ícone decorativo opcional', () => {
    const { container } = render(<Badge tone="accent" icon="check">Concluído</Badge>);
    expect(container.querySelector('[data-icon="check"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('não é interativo', () => {
    render(<Badge tone="info">Novo</Badge>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
