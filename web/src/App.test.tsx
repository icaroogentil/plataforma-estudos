// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('provê o ToastProvider: falha ao concluir mostra o aviso na região viva', async () => {
    const lesson = {
      id: 2, courseId: 5, courseName: 'Curso Exemplo', groupName: 'Módulo 01', title: 'Segunda aula', durationSec: 600,
      missing: false, positionSec: 0, completed: false, attachments: [], groupAttachments: [], prevId: null, nextId: null,
    };
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const res = (ok: boolean, body: unknown) => ({ ok, status: ok ? 200 : 500, statusText: 'x', json: async () => body });
        if (url === '/api/lessons/2') return res(true, lesson);
        if (url.startsWith('/api/progress/')) return res(false, {});
        return res(false, {});
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/aula/2']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    expect(await screen.findByRole('button', { name: 'Fechar aviso' })).toBeInTheDocument();
  });
});
