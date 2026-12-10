// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';
import { useShortcutsHelp } from './ShortcutsDialog';

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
});

function montar(url: string, cache: Array<[unknown[], unknown]> = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const [k, v] of cache) client.setQueryData(k, v);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <AppShell><h1>Página</h1></AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const trilha = () => within(screen.getByRole('navigation', { name: 'Trilha' }));

describe('AppShell', () => {
  it('renderiza marca ligada à Biblioteca, tema, link de pular e main#conteudo', () => {
    montar('/');
    expect(screen.getByRole('link', { name: 'Estudos' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: /aparência/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute('href', '#conteudo');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'conteudo');
    expect(main).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('na Biblioteca a trilha tem só o item atual e não há voltar', () => {
    montar('/');
    expect(trilha().getByText('Biblioteca')).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: /voltar para/i })).not.toBeInTheDocument();
  });

  it('no curso mostra Biblioteca > rótulo genérico sem cache, e voltar leva à Biblioteca', () => {
    montar('/curso/3');
    expect(trilha().getByRole('link', { name: 'Biblioteca' })).toHaveAttribute('href', '/');
    expect(trilha().getByText('Curso')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Voltar para Biblioteca' })).toHaveAttribute('href', '/');
  });

  it('no curso usa o nome do cache', () => {
    montar('/curso/3', [[['course', 3], { id: 3, name: 'Curso Exemplo' }]]);
    expect(trilha().getByText('Curso Exemplo')).toHaveAttribute('aria-current', 'page');
  });

  it('na aula: Biblioteca > Curso > Aula, e o voltar aponta para o Curso', () => {
    montar('/aula/9', [[['lesson', 9], { id: 9, courseId: 3, courseName: 'Curso Exemplo', title: 'Aula 1' }]]);
    expect(trilha().getByRole('link', { name: 'Curso Exemplo' })).toHaveAttribute('href', '/curso/3');
    expect(trilha().getByText('Aula 1')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Voltar para Curso Exemplo' })).toHaveAttribute('href', '/curso/3');
  });

  it('na aula sem cache usa rótulos genéricos e o voltar cai na Biblioteca', () => {
    montar('/aula/9');
    expect(trilha().getByText('Aula')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Voltar para Biblioteca' })).toHaveAttribute('href', '/');
  });

  it('na revisão: Biblioteca > Revisão', () => {
    montar('/revisao/4');
    expect(trilha().getByText('Revisão')).toHaveAttribute('aria-current', 'page');
  });

  describe('atalhos', () => {
    beforeEach(() => {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
    });
    afterEach(() => {
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    });

    it('o botão "Atalhos" do cabeçalho abre o diálogo; Esc fecha e devolve o foco ao botão', () => {
      montar('/');
      const botao = within(screen.getByRole('banner')).getByRole('button', { name: /atalhos/i });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      botao.focus();
      fireEvent.click(botao);
      const dlg = screen.getByRole('dialog', { name: 'Atalhos de teclado' });
      fireEvent.keyDown(dlg, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(botao).toHaveFocus();
    });

    it('páginas filhas abrem o diálogo pelo contexto (usado pelo "?" da aula)', () => {
      function Filha() {
        const abrir = useShortcutsHelp();
        return <button type="button" onClick={abrir}>pedir ajuda</button>;
      }
      const client = new QueryClient();
      render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={['/']}>
            <AppShell><h1>Página</h1><Filha /></AppShell>
          </MemoryRouter>
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByText('pedir ajuda'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });
});
