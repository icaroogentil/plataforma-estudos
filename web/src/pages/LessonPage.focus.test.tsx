// @vitest-environment jsdom
/**
 * Foco e anúncio ao trocar de aula, com a casca (AppShell/useRouteFocus) de verdade.
 * Regra: o foco vai para o h1 só quando a aula da rota já está na tela; se o foco estava no
 * player, ele fica lá e o título novo é anunciado pela região viva (um mecanismo por vez).
 */
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AppShell } from '../components/AppShell';
import { ToastProvider } from '../components/Toast';
import { LessonPage } from './LessonPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(hold: { 2?: Promise<void> } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const ok = (b: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => b });
    const m = /^\/api\/lessons\/(\d+)$/.exec(url);
    if (m) {
      const id = Number(m[1]);
      if (id === 2 && hold[2]) await hold[2];
      return ok({ id, courseId: 5, courseName: 'C', groupName: 'M', title: `Aula ${id}`, durationSec: 600, missing: false, positionSec: 0,
        completed: false, attachments: [], groupAttachments: [], prevId: id > 1 ? id - 1 : null, nextId: id < 2 ? 2 : null });
    }
    return { ok: false, status: 404, statusText: 'NF', json: async () => ({}) };
  }));
}

function montar(url: string) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <ToastProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<><h1>Biblioteca</h1><Link to="/aula/1">Abrir aula 1</Link></>} />
              <Route path="/aula/:id" element={<LessonPage />} />
            </Routes>
          </AppShell>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const anuncio = () => document.querySelector('.lesson-announcer')?.textContent ?? '';

it('F1: com o foco no vídeo, a troca de aula mantém o foco no player e anuncia o título novo uma vez', async () => {
  let release: () => void = () => {};
  stub({ 2: new Promise<void>((r) => (release = r)) });
  montar('/aula/1');
  await screen.findByRole('heading', { level: 1, name: 'Aula 1' });
  const v = document.querySelector('video') as HTMLVideoElement;
  v.tabIndex = 0;
  v.focus();
  fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
  await new Promise((r) => setTimeout(r, 20));
  expect(v).toHaveFocus();
  release();
  await screen.findByRole('heading', { level: 1, name: 'Aula 2' });
  await waitFor(() => expect(anuncio()).toBe('Aula: Aula 2'));
  expect(v).toHaveFocus();
});

it('F1: com o foco fora do player, o foco vai para o h1 só quando a aula nova está na tela (sem anúncio duplicado)', async () => {
  let release: () => void = () => {};
  stub({ 2: new Promise<void>((r) => (release = r)) });
  montar('/aula/1');
  await screen.findByRole('heading', { level: 1, name: 'Aula 1' });
  const proxima = screen.getByRole('link', { name: /Próxima/ });
  proxima.focus();
  fireEvent.click(proxima);
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.getByRole('heading', { level: 1, name: 'Aula 1' })).not.toHaveFocus(); // título antigo não recebe o foco
  release();
  const h1 = await screen.findByRole('heading', { level: 1, name: 'Aula 2' });
  await waitFor(() => expect(h1).toHaveFocus());
  expect(anuncio()).toBe('');
});

it('F1: vindo da Biblioteca, o foco vai para o h1 da aula (não para o <main>) quando ela carrega', async () => {
  stub();
  montar('/');
  fireEvent.click(screen.getByRole('link', { name: 'Abrir aula 1' }));
  const h1 = await screen.findByRole('heading', { level: 1, name: 'Aula 1' });
  await waitFor(() => expect(h1).toHaveFocus());
  expect(screen.getByRole('main')).not.toHaveFocus();
});

it('F1: carga direta da aula não rouba o foco', async () => {
  stub();
  montar('/aula/1');
  await screen.findByRole('heading', { level: 1, name: 'Aula 1' });
  await new Promise((r) => setTimeout(r, 20));
  expect(document.body).toHaveFocus();
  expect(anuncio()).toBe('');
});
