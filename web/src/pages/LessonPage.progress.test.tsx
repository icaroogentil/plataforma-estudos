// @vitest-environment jsdom
/**
 * Integridade do progresso de estudo contra um SERVIDOR FALSO COM ESTADO: o GET da aula devolve o
 * que foi gravado, o PUT segue as regras de server/store/progress.ts (conclusão automática a 90%,
 * supressão manual e "vale a gravação mais recente" por observedAgoMs) e a ordem das respostas
 * é controlável por portões.
 */
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import { renderRoute as renderPlain } from '../test-utils';
import { LessonPage } from './LessonPage';

const renderApp = (el: ReactElement, url: string) => renderPlain(<ToastProvider>{el}</ToastProvider>, '/aula/:id', url);

const l = (id: number) => ({ id, title: `Aula ${id}`, durationSec: 600, positionSec: 0, completed: false, missing: false, warnings: [] });
const course = {
  id: 5, name: 'Curso', status: 'confirmado', missing: false, percent: 0, totalLessons: 2, completedLessons: 0, warnings: [],
  root: { id: 1, name: 'Curso', kind: 'normal', attachments: [], lessons: [], groups: [
    { id: 10, name: 'Módulo 01', kind: 'normal', attachments: [], groups: [], lessons: [l(1), l(2)] },
  ] },
};

type Body = { positionSec: number; durationSec: number; completed?: boolean; observedAgoMs?: number };
interface Gates {
  /** Segura o GET da aula (o estado é lido quando a requisição chega). */
  lessonGet?: (id: number, n: number) => Promise<void> | undefined;
  /** Segura o PUT antes de o servidor processar. */
  put?: (id: number, body: Body, n: number) => Promise<void> | undefined;
  /** Segura a resposta do PUT depois de o servidor processar. */
  respond?: (id: number, body: Body) => Promise<void> | undefined;
  /** Falha de rede (lança) ou status de erro para um PUT. */
  fail?: (id: number, body: Body) => 'rede' | number | undefined;
}

/** Servidor em memória com as regras do servidor real. */
function fakeServer(initial: Record<number, number | { pos: number; at: number }>, gates: Gates = {}) {
  const pos: Record<number, number> = {};
  const at: Record<number, number> = {};
  for (const [k, v] of Object.entries(initial)) {
    pos[Number(k)] = typeof v === 'number' ? v : v.pos;
    if (typeof v !== 'number') at[Number(k)] = v.at;
  }
  const dur: Record<number, number> = {};
  const completed: Record<number, boolean> = {};
  const suppressed: Record<number, boolean> = {};
  const puts: { id: number; body: Body }[] = [];
  const gets: Record<number, number> = {};
  let nPut = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const ok = (b: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => b });
    let m = /^\/api\/lessons\/(\d+)$/.exec(url);
    if (m) {
      const id = Number(m[1]);
      gets[id] = (gets[id] ?? 0) + 1;
      const snapshot = { positionSec: pos[id] ?? 0, completed: completed[id] ?? false };
      const g = gates.lessonGet?.(id, gets[id]);
      if (g) await g;
      return ok({ id, courseId: 5, courseName: 'Curso', groupName: 'Módulo 01', title: `Aula ${id}`, durationSec: 600, missing: false,
        ...snapshot, attachments: [], groupAttachments: [], prevId: id > 1 ? id - 1 : null, nextId: id < 2 ? id + 1 : null });
    }
    if (url === '/api/courses/5') return ok(course);
    m = /^\/api\/progress\/(\d+)$/.exec(url);
    if (m) {
      const id = Number(m[1]);
      const body = JSON.parse(String(init!.body)) as Body;
      nPut += 1;
      const g = gates.put?.(id, body, nPut);
      if (g) await g;
      const f = gates.fail?.(id, body);
      if (f === 'rede') throw new TypeError('Failed to fetch');
      if (typeof f === 'number') return { ok: false, status: f, statusText: 'Erro', json: async () => ({}) };
      puts.push({ id, body });
      const now = Date.now();
      const stamp = now - (body.observedAgoMs ?? 0);
      const stored = () => ({ positionSec: pos[id] ?? 0, durationSec: dur[id] ?? 600, completed: completed[id] ?? false });
      let resp;
      if (at[id] !== undefined && body.observedAgoMs !== undefined && at[id] > stamp) {
        resp = stored(); // gravação mais antiga: ignorada
      } else {
        pos[id] = body.positionSec;
        dur[id] = body.durationSec;
        at[id] = stamp;
        if (body.completed !== undefined) {
          completed[id] = body.completed;
          suppressed[id] = !body.completed;
        } else if (!completed[id] && !suppressed[id] && body.positionSec / body.durationSec >= 0.9) completed[id] = true;
        resp = stored();
      }
      const r = gates.respond?.(id, body);
      if (r) await r;
      return ok(resp);
    }
    return { ok: false, status: 404, statusText: 'NF', json: async () => ({}) };
  }));
  return { pos, at, puts, gets };
}

const video = () => document.querySelector('video') as HTMLVideoElement;
function prepare(v: HTMLVideoElement, t: number, d = 600) {
  Object.defineProperty(v, 'currentTime', { writable: true, configurable: true, value: t });
  Object.defineProperty(v, 'duration', { writable: true, configurable: true, value: d });
}
const tick = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('integridade do progresso (servidor falso com estado)', () => {
  it('P1: voltar a uma aula em cache retoma do ponto gravado nesta sessão, mesmo antes do refetch chegar', async () => {
    const srv = fakeServer({ 1: 0 }, {
      lessonGet: (id, n) => (id === 1 && n === 2 ? new Promise<void>(() => {}) : undefined), // refetch nunca chega
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 500);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(500));

    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    prepare(v, 0);
    fireEvent.loadedMetadata(v);

    fireEvent.click(screen.getByRole('link', { name: /Anterior/ }));
    await screen.findByRole('heading', { name: 'Aula 1' });
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    expect(v.currentTime).toBe(497);
    await waitFor(() => expect(srv.gets[1]).toBe(2)); // a aula em cache é buscada de novo ao voltar
  });

  it('P1: refetch que traz um ponto mais novo (outro aparelho) refaz o seek se o usuário ainda não interagiu', async () => {
    let release: () => void = () => {};
    const srv = fakeServer({ 1: 0 }, {
      lessonGet: (id, n) => (id === 1 && n === 2 ? new Promise<void>((r) => (release = r)) : undefined),
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    prepare(v, 0);
    fireEvent.loadedMetadata(v);

    srv.pos[1] = 500; // outro aparelho
    srv.at[1] = Date.now();
    fireEvent.click(screen.getByRole('link', { name: /Anterior/ }));
    await screen.findByRole('heading', { name: 'Aula 1' });
    prepare(v, 0);
    fireEvent.loadedMetadata(v); // o <video> carregou com o ponto velho do cache
    expect(v.currentTime).toBe(0);
    await waitFor(() => expect(srv.gets[1]).toBe(2));
    release();
    await waitFor(() => expect(v.currentTime).toBe(497));
    expect(screen.getByText(/Retomando de 8:17/)).toBeInTheDocument();
  });

  it('P1: depois que o usuário toca, um refetch não move o ponto de reprodução', async () => {
    let release: () => void = () => {};
    const srv = fakeServer({ 1: 0 }, {
      lessonGet: (id, n) => (id === 1 && n === 2 ? new Promise<void>((r) => (release = r)) : undefined),
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    srv.pos[1] = 500;
    srv.at[1] = Date.now();
    fireEvent.click(screen.getByRole('link', { name: /Anterior/ }));
    await screen.findByRole('heading', { name: 'Aula 1' });
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    fireEvent.play(v); // o usuário deu play
    prepare(v, 4);
    await waitFor(() => expect(srv.gets[1]).toBe(2));
    release();
    await tick();
    expect(v.currentTime).toBe(4);
  });

  it('P2: pendente local mais avançado vale na retomada enquanto não é enviado', async () => {
    localStorage.setItem('estudos.pendente.1', JSON.stringify({ positionSec: 400, durationSec: 600, atualizadoEm: Date.now() - 1000 }));
    const srv = fakeServer({ 1: 100 }, { put: (id, b) => (id === 1 && b.positionSec === 400 ? new Promise<void>(() => {}) : undefined) });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    expect(v.currentTime).toBe(397);
    expect(srv.pos[1]).toBe(100);
  });

  it('P2: o reenvio do pendente atualiza a aula (o GET que chegou antes trazia o ponto velho) e nada o sobrescreve', async () => {
    localStorage.setItem('estudos.pendente.1', JSON.stringify({ positionSec: 400, durationSec: 600, atualizadoEm: Date.now() - 1000 }));
    let releaseGet: () => void = () => {};
    const srv = fakeServer({ 1: 100 }, {
      lessonGet: (id, n) => (id === 1 && n === 1 ? new Promise<void>((r) => (releaseGet = r)) : undefined),
    });
    renderApp(<LessonPage />, '/aula/1');
    await waitFor(() => expect(srv.pos[1]).toBe(400)); // o reenvio chegou ao servidor
    await waitFor(() => expect(localStorage.getItem('estudos.pendente.1')).toBeNull());
    releaseGet(); // o GET (lido com 100) responde depois
    await screen.findByRole('heading', { name: 'Aula 1' });
    await tick();
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    await waitFor(() => expect(v.currentTime).toBe(397));
    fireEvent.play(v);
    prepare(v, 410);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(410));
    expect(srv.puts.filter((p) => p.id === 1).map((p) => p.body.positionSec)).toEqual([400, 410]);
  });

  it('P3: pendente antigo leva o carimbo da observação e não sobrescreve progresso mais novo de outro aparelho', async () => {
    const ontem = Date.now() - 86_400_000;
    localStorage.setItem('estudos.pendente.2', JSON.stringify({ positionSec: 50, durationSec: 600, atualizadoEm: ontem }));
    const srv = fakeServer({ 1: 0, 2: { pos: 550, at: Date.now() } });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    await waitFor(() => expect(localStorage.getItem('estudos.pendente.2')).toBeNull());
    expect(srv.puts.find((p) => p.id === 2)?.body).toEqual({ positionSec: 50, durationSec: 600, observedAgoMs: expect.any(Number) });
    expect(srv.puts.find((p) => p.id === 2)!.body.observedAgoMs).toBeGreaterThanOrEqual(86_400_000);
    expect(srv.pos[2]).toBe(550);
  });

  it('P4: reenvio lento do pendente concorrendo com o progresso normal não faz o servidor regredir', async () => {
    let releaseOld: () => void = () => {};
    let fail = true;
    const srv = fakeServer({ 1: 0 }, {
      put: (_id, body) => (!fail && body.positionSec === 100 ? new Promise<void>((r) => (releaseOld = r)) : undefined),
      fail: () => {
        if (!fail) return undefined;
        fail = false;
        return 'rede';
      },
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 100);
    fireEvent.pause(v);
    await waitFor(() => expect(localStorage.getItem('estudos.pendente.1')).not.toBeNull());
    act(() => void window.dispatchEvent(new Event('online')));
    await tick(10);
    prepare(v, 300);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(300));
    releaseOld();
    await tick(30);
    expect(srv.pos[1]).toBe(300);
    expect(localStorage.getItem('estudos.pendente.1')).toBeNull();
  });

  it('P5: Desfazer da conclusão automática usa a posição atual do player', async () => {
    const srv = fakeServer({ 1: 0 });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 545);
    fireEvent.pause(v);
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    prepare(v, 598);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(598));
    prepare(v, 599);
    fireEvent.click(undo);
    await waitFor(() => expect(srv.puts.at(-1)?.body).toMatchObject({ completed: false }));
    expect(srv.puts.at(-1)?.body).toMatchObject({ positionSec: 599, durationSec: 600 });
  });

  it('P6: seek recusado no loadedmetadata não grava ~10 s por cima do ponto salvo; é reaplicado em loadeddata', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const srv = fakeServer({ 1: 400 });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    Object.defineProperty(v, 'duration', { configurable: true, value: 600 });
    let t = 0;
    let aceita = false;
    Object.defineProperty(v, 'currentTime', { configurable: true, get: () => t, set: (x: number) => { if (aceita) t = x; } });
    fireEvent.loadedMetadata(v); // seek recusado (Safari do iPhone, fonte lenta)
    vi.setSystemTime(Date.now() + 11_000);
    t = 11;
    fireEvent.timeUpdate(v);
    fireEvent.pause(v);
    await tick();
    expect(srv.puts.filter((p) => p.id === 1)).toEqual([]);
    expect(srv.pos[1]).toBe(400);

    aceita = true;
    t = 0;
    fireEvent.loadedData(v);
    expect(t).toBe(397);
    fireEvent.seeked(v);
    vi.setSystemTime(Date.now() + 11_000);
    t = 408;
    fireEvent.timeUpdate(v);
    await waitFor(() => expect(srv.pos[1]).toBe(408));
  });

  it('P6: "Do início" libera a gravação de posições baixas', async () => {
    const srv = fakeServer({ 1: 400 });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    fireEvent.click(screen.getByRole('button', { name: 'Do início' }));
    prepare(v, 12);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(12));
  });

  it('P7: pendente que o servidor recusa (404) sai da fila e a faixa de falha some quando o progresso volta a ser salvo', async () => {
    localStorage.setItem('estudos.pendente.99', JSON.stringify({ positionSec: 10, durationSec: 600, atualizadoEm: 1 }));
    let netDown = true;
    const srv = fakeServer({ 1: 0 }, { fail: (id) => (id === 99 ? 404 : netDown && id === 1 ? 'rede' : undefined) });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 50);
    fireEvent.pause(v);
    expect(await screen.findByText(/Não foi possível salvar o progresso/)).toBeInTheDocument();
    expect(localStorage.getItem('estudos.pendente.99')).toBeNull(); // recusado pelo servidor: descartado
    netDown = false;
    act(() => void window.dispatchEvent(new Event('online')));
    prepare(v, 80);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(80));
    await waitFor(() => expect(screen.queryByText(/Não foi possível salvar o progresso/)).toBeNull());
    expect(localStorage.getItem('estudos.pendente.1')).toBeNull();
  });

  it('P7: um reenvio que começou antes de uma nova falha não apaga a faixa ao terminar', async () => {
    localStorage.setItem('estudos.pendente.99', JSON.stringify({ positionSec: 10, durationSec: 600, atualizadoEm: 1 }));
    let release99: () => void = () => {};
    fakeServer({ 1: 0 }, {
      put: (id) => (id === 99 ? new Promise<void>((r) => (release99 = r)) : undefined),
      fail: (id) => (id === 99 ? 404 : 'rede'),
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 50);
    fireEvent.pause(v); // falha de rede enquanto o reenvio do 99 ainda está no ar
    expect(await screen.findByText(/Não foi possível salvar o progresso/)).toBeInTheDocument();
    release99();
    await tick(30);
    expect(screen.getByText(/Não foi possível salvar o progresso/)).toBeInTheDocument();
    expect(screen.queryByText('Progresso salvo')).toBeNull();
    expect(localStorage.getItem('estudos.pendente.1')).not.toBeNull();
    expect(localStorage.getItem('estudos.pendente.99')).toBeNull();
  });

  it('P8: resposta atrasada de um PUT de posição não desfaz o Concluir', async () => {
    let releaseResp: () => void = () => {};
    let first = true;
    const srv = fakeServer({ 1: 0 }, {
      respond: (_id, body) => {
        if (!first || body.completed !== undefined) return undefined;
        first = false;
        return new Promise<void>((r) => (releaseResp = r));
      },
    });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    const v = video();
    prepare(v, 0);
    fireEvent.loadedMetadata(v);
    prepare(v, 100);
    fireEvent.pause(v);
    await waitFor(() => expect(srv.pos[1]).toBe(100));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(() => expect(srv.puts.at(-1)?.body.completed).toBe(true));
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
    releaseResp(); // responde completed=false (lido antes do clique)
    await tick();
    expect(screen.getByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });
});

describe('transição entre aulas (keepPreviousData)', () => {
  it('Concluir e Shift+C não agem na aula anterior ainda na tela', async () => {
    const srv = fakeServer({ 1: 0 }, { lessonGet: (id) => (id === 2 ? new Promise<void>(() => {}) : undefined) });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await waitFor(() => expect(srv.gets[2]).toBe(1));
    expect(screen.getByRole('heading', { name: 'Aula 1' })).toBeInTheDocument(); // aula anterior ainda na tela
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como concluída' }));
    fireEvent.keyDown(document.body, { key: 'C', shiftKey: true });
    await tick();
    expect(srv.puts.filter((p) => p.body.completed !== undefined)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Marcar como concluída' })).toBeInTheDocument();
  });

  it('Concluir fica desabilitado durante a transição e volta ao normal quando a nova aula chega', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((r) => { liberar = r; });
    const srv = fakeServer({ 1: 0 }, { lessonGet: (id) => (id === 2 ? portao : undefined) });
    renderApp(<LessonPage />, '/aula/1');
    await screen.findByRole('heading', { name: 'Aula 1' });
    expect(screen.getByRole('button', { name: 'Marcar como concluída' })).toBeEnabled();
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await waitFor(() => expect(srv.gets[2]).toBe(1));
    expect(screen.getByRole('heading', { name: 'Aula 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar como concluída' })).toBeDisabled();
    liberar();
    await screen.findByRole('heading', { name: 'Aula 2' });
    expect(screen.getByRole('button', { name: 'Marcar como concluída' })).toBeEnabled();
  });
});
