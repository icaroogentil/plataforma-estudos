// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseTreeDto } from '../../../shared/dto';
import { arvoreExemplo, aula, grupo } from '../components/reviewFixtures';
import { ToastProvider } from '../components/Toast';
import { ReviewPage } from './ReviewPage';

function curso(over: Partial<CourseTreeDto> = {}): CourseTreeDto {
  return {
    id: 5,
    name: 'Curso Exemplo',
    status: 'novo',
    missing: false,
    percent: 0,
    totalLessons: 2,
    completedLessons: 0,
    warnings: [],
    root: arvoreExemplo(),
    ...over,
  };
}

interface Opts {
  course?: CourseTreeDto | 'erro';
  confirmOk?: boolean;
}

function abrir({ course = curso(), confirmOk = true }: Opts = {}) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/courses/5' && !init?.method) {
        return course === 'erro'
          ? { ok: false, status: 500, statusText: 'Erro', json: async () => ({}) }
          : { ok: true, status: 200, statusText: 'OK', json: async () => course };
      }
      if (url === '/api/courses/5/confirm') {
        return confirmOk
          ? { ok: true, status: 200, statusText: 'OK', json: async () => ({ ok: true }) }
          : { ok: false, status: 500, statusText: 'Erro', json: async () => ({}) };
      }
      return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/revisao/5']}>
          <Where />
          <Routes>
            <Route path="/revisao/:id" element={<ReviewPage />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { calls, invalidate };
}

afterEach(() => vi.unstubAllGlobals());

describe('ReviewPage', () => {
  it('mostra carregando e depois título, resumo, avisos e árvore', async () => {
    abrir({ course: curso({ warnings: ['2 arquivos foram para o grupo por não terem vínculo'] }) });
    expect(screen.getByText('Carregando o curso…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar: Curso Exemplo' })).toBeInTheDocument();
    expect(screen.getByText('módulos')).toBeInTheDocument();
    expect(screen.getByText('2 arquivos sem aula correspondente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Módulo A/ })).toBeInTheDocument();
    expect(screen.getByText(/npm run ajustes/)).toBeInTheDocument();
  });

  it('erro de carregamento oferece nova tentativa', async () => {
    const { calls } = abrir({ course: 'erro' });
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    fireEvent.click(retry);
    await waitFor(() => expect(calls.filter((c) => c === 'GET /api/courses/5').length).toBeGreaterThan(1));
  });

  it('Confirmar chama a API, invalida biblioteca e curso, mostra toast e vai ao curso', async () => {
    const { calls, invalidate } = abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Curso confirmado')).toBeInTheDocument();
    expect(calls).toContain('POST /api/courses/5/confirm');
    const keys = invalidate.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys).toContain('["library"]');
    expect(keys).toContain('["course",5]');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/curso/5'));
  });

  it('erro ao confirmar mostra toast de erro e permanece na página', async () => {
    abrir({ confirmOk: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível confirmar');
    expect(screen.getByTestId('where')).toHaveTextContent('/revisao/5');
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeEnabled();
  });

  it('Estudar leva à primeira aula disponível ainda não concluída, sem exigir confirmação', async () => {
    const root = grupo(1, 'C', {
      groups: [grupo(2, 'M', { lessons: [aula(1, { missing: true }), aula(2, { completed: true }), aula(3), aula(4)] })],
    });
    abrir({ course: curso({ root }) });
    const link = await screen.findByRole('link', { name: /Estudar/ });
    expect(link).toHaveAttribute('href', '/aula/3');
  });

  it('Estudar cai para a primeira aula disponível se todas estão concluídas', async () => {
    const root = grupo(1, 'C', { groups: [grupo(2, 'M', { lessons: [aula(1, { missing: true }), aula(2, { completed: true })] })] });
    abrir({ course: curso({ root }) });
    expect(await screen.findByRole('link', { name: /Estudar/ })).toHaveAttribute('href', '/aula/2');
  });

  it('sem aulas disponíveis não mostra Estudar', async () => {
    abrir({ course: curso({ root: grupo(1, 'C') }) });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /Estudar/ })).toBeNull();
  });

  it('curso já confirmado: "Já confirmado" desabilitado, sem Confirmar', async () => {
    abrir({ course: curso({ status: 'confirmado' }) });
    const done = await screen.findByRole('button', { name: /Já confirmado/ });
    expect(done).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });
});
