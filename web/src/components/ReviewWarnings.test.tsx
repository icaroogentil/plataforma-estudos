// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { interpretWarning, ReviewWarnings } from './ReviewWarnings';

describe('interpretWarning', () => {
  it('arquivos sem vínculo (plural): informação, sem ação', () => {
    const r = interpretWarning('6 arquivos foram para o grupo por não terem vínculo');
    expect(r.tone).toBe('info');
    expect(r.title).toBe('6 arquivos sem aula correspondente');
    expect(r.meaning).toMatch(/junto do módulo/);
    expect(r.action).toBeNull();
  });

  it('arquivo sem vínculo (singular)', () => {
    expect(interpretWarning('1 arquivo foi para o grupo por não ter vínculo').title).toBe('1 arquivo sem aula correspondente');
  });

  it('padrão de código inválido: aviso com ação de ajustes', () => {
    const r = interpretWarning('Padrão de código inválido nos ajustes: [a-');
    expect(r.tone).toBe('warn');
    expect(r.action).toMatch(/npm run ajustes/);
  });

  it('texto desconhecido: mostra como veio', () => {
    const r = interpretWarning('Algo inesperado aconteceu');
    expect(r).toEqual({ tone: 'warn', title: 'Algo inesperado aconteceu', meaning: null, action: null });
  });
});

describe('ReviewWarnings', () => {
  it('não renderiza nada sem avisos', () => {
    const { container } = render(<ReviewWarnings warnings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza título, "O que significa" e "O que fazer"', () => {
    render(<ReviewWarnings warnings={['Padrão de código inválido nos ajustes: x', 'Texto solto']} />);
    expect(screen.getByRole('heading', { name: '2 avisos' })).toBeInTheDocument();
    expect(screen.getByText('Padrão de código inválido nos ajustes: x')).toBeInTheDocument();
    expect(screen.getAllByText('O que significa')).toHaveLength(1);
    expect(screen.getByText('O que fazer')).toBeInTheDocument();
    expect(screen.getByText('Texto solto')).toBeInTheDocument();
  });

  it('usa singular com um aviso', () => {
    render(<ReviewWarnings warnings={['Texto solto']} />);
    expect(screen.getByRole('heading', { name: '1 aviso' })).toBeInTheDocument();
  });
});
