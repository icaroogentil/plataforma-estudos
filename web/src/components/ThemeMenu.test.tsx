// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeMenu } from './ThemeMenu';

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#F7F5F0" />';
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })),
  );
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('ThemeMenu', () => {
  it('abre o menu com as três opções e Automático marcado por padrão', () => {
    render(<ThemeMenu />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aparência/i }));
    expect(screen.getAllByRole('menuitemradio').map((e) => e.textContent?.replace('✓', ''))).toEqual([
      'Claro',
      'Escuro',
      'Automático (segue o sistema)',
    ]);
    expect(screen.getByRole('menuitemradio', { name: /automático/i })).toBeChecked();
  });

  it('escolher uma opção aplica, persiste e fecha o menu', () => {
    render(<ThemeMenu />);
    fireEvent.click(screen.getByRole('button', { name: /aparência/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('estudos.tema')).toBe('escuro');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aparência/i }));
    expect(screen.getByRole('menuitemradio', { name: 'Escuro' })).toBeChecked();
  });

  it('Esc e clique fora fecham o menu', () => {
    render(<ThemeMenu />);
    const abrir = () => fireEvent.click(screen.getByRole('button', { name: /aparência/i }));
    abrir();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    abrir();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
