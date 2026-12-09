import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

/** Responde ao fetch por URL exata; devolve 404 para o resto. */
export function mockFetch(routes: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = routes[url];
      if (body === undefined) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      return { ok: true, status: 200, statusText: 'OK', json: async () => body };
    }),
  );
}

export function renderRoute(element: ReactElement, path: string, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Monta a rota /aula/:id com MemoryRouter, para testar navegação entre aulas. */
export function renderApp(element: ReactElement, url: string) {
  return renderRoute(element, '/aula/:id', url);
}

/**
 * Responde ao fetch com uma fila de respostas por rota ("URL" para GET, "POST URL" para POST).
 * Cada chamada consome a próxima resposta; a última se repete.
 */
export function mockFetchQueue(routes: Record<string, unknown[]>): void {
  const queues = Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, [...v]]));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const key = init?.method && init.method !== 'GET' ? `${init.method} ${url}` : url;
      const queue = queues[key];
      if (!queue) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      const body = queue.length > 1 ? queue.shift() : queue[0];
      return { ok: true, status: 200, statusText: 'OK', json: async () => body };
    }),
  );
}
