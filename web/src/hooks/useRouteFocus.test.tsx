// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { usePageTitle } from './usePageTitle';
import { useRouteFocus } from './useRouteFocus';

function Raiz() {
  const ref = useRef<HTMLElement>(null);
  useRouteFocus(ref);
  return (
    <>
      <Link to="/a">ir a</Link>
      <Link to="/b">ir b</Link>
      <Link to="/c">ir c</Link>
      <main ref={ref} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<h1>Início</h1>} />
          <Route path="/a" element={<h1>Página A</h1>} />
          <Route path="/b" element={<p>sem título</p>} />
          <Route path="/c" element={<div data-route-focus="self"><h1>Cuida do próprio foco</h1></div>} />
        </Routes>
      </main>
    </>
  );
}

describe('useRouteFocus', () => {
  it('não rouba o foco na carga inicial', () => {
    render(<MemoryRouter><Raiz /></MemoryRouter>);
    expect(document.body).toHaveFocus();
  });

  it('ao navegar foca o h1 da nova página', () => {
    render(<MemoryRouter><Raiz /></MemoryRouter>);
    act(() => screen.getByRole('link', { name: 'ir a' }).click());
    expect(screen.getByRole('heading', { name: 'Página A' })).toHaveFocus();
  });

  it('página marcada com data-route-focus="self" cuida do próprio foco: o hook não mexe', () => {
    render(<MemoryRouter><Raiz /></MemoryRouter>);
    act(() => screen.getByRole('link', { name: 'ir c' }).click());
    expect(document.body).toHaveFocus();
  });

  it('sem h1 foca o main', () => {
    render(<MemoryRouter><Raiz /></MemoryRouter>);
    act(() => screen.getByRole('link', { name: 'ir b' }).click());
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

describe('usePageTitle', () => {
  it('monta "titulo · contexto · Estudos" e atualiza quando muda', () => {
    const { rerender } = renderHook(({ t, c }) => usePageTitle(t, c), { initialProps: { t: 'Aula 1', c: 'Curso X' as string | undefined } });
    expect(document.title).toBe('Aula 1 · Curso X · Estudos');
    rerender({ t: 'Aula 2', c: undefined });
    expect(document.title).toBe('Aula 2 · Estudos');
  });

  it('sem título usa só o nome do app', () => {
    renderHook(() => usePageTitle(undefined));
    expect(document.title).toBe('Estudos');
  });
});
