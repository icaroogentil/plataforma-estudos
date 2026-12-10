// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from './useTheme';

type Ouvinte = (e: { matches: boolean }) => void;
let sistemaEscuro = false;
let ouvintes: Ouvinte[] = [];

function mudarSistema(escuro: boolean) {
  sistemaEscuro = escuro;
  ouvintes.forEach((l) => l({ matches: escuro }));
}

beforeEach(() => {
  sistemaEscuro = false;
  ouvintes = [];
  document.head.innerHTML = '<meta name="theme-color" content="#F7F5F0" />';
  document.documentElement.removeAttribute('data-theme');
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      get matches() {
        return sistemaEscuro;
      },
      addEventListener: (_: string, l: Ouvinte) => ouvintes.push(l),
      removeEventListener: (_: string, l: Ouvinte) => {
        ouvintes = ouvintes.filter((x) => x !== l);
      },
    })),
  );
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

const attr = () => document.documentElement.dataset.theme;
const meta = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

describe('useTheme', () => {
  it('começa em auto e aplica o tema do sistema', () => {
    sistemaEscuro = true;
    const { result } = renderHook(() => useTheme());
    expect(result.current.tema).toBe('auto');
    expect(attr()).toBe('dark');
    expect(meta()).toBe('#151412');
  });

  it('escolha manual aplica o atributo, a meta e persiste', () => {
    const { result } = renderHook(() => useTheme());
    expect(attr()).toBe('light');
    act(() => result.current.setTema('escuro'));
    expect(attr()).toBe('dark');
    expect(meta()).toBe('#151412');
    expect(localStorage.getItem('estudos.tema')).toBe('escuro');
    act(() => result.current.setTema('claro'));
    expect(attr()).toBe('light');
    expect(meta()).toBe('#F7F5F0');
  });

  it('lê a preferência salva', () => {
    localStorage.setItem('estudos.tema', 'escuro');
    const { result } = renderHook(() => useTheme());
    expect(result.current.tema).toBe('escuro');
    expect(attr()).toBe('dark');
  });

  it('em auto reage ao vivo ao sistema; em manual ignora', () => {
    const { result } = renderHook(() => useTheme());
    act(() => mudarSistema(true));
    expect(attr()).toBe('dark');
    act(() => mudarSistema(false));
    expect(attr()).toBe('light');
    act(() => result.current.setTema('claro'));
    act(() => mudarSistema(true));
    expect(attr()).toBe('light');
  });

  it('remove o ouvinte ao desmontar', () => {
    const { unmount } = renderHook(() => useTheme());
    expect(ouvintes).toHaveLength(1);
    unmount();
    expect(ouvintes).toHaveLength(0);
  });
});
