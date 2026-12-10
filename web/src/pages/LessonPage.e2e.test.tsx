// @vitest-environment jsdom
/**
 * Front e servidor REAIS (buildApp + SQLite em memória, fetch roteado para app.inject) com o relógio do aparelho
 * errado: o servidor só recebe a IDADE da observação, então relógio atrasado/adiantado não muda quem vence.
 */
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../../server/app';
import { ScanService } from '../../../server/scan/service';
import { openDb } from '../../../server/store/db';
import { ToastProvider } from '../components/Toast';
import { renderRoute } from '../test-utils';
import { backoffMs } from '../progressReporter';
import { LessonPage } from './LessonPage';

vi.mock('../progressReporter', async (orig) => ({ ...(await orig<typeof import('../progressReporter')>()), backoffMs: vi.fn(() => 100) }));

const H = 3600_000;
const realNow = Date.now.bind(Date);
let root: string;
let app: FastifyInstance;
const net = {
  skew: 0,
  ignorarPut: undefined as undefined | ((b: { completed?: boolean }) => object | undefined),
  offline: false,
  /** Segura a resposta de um PUT até o portão abrir. */
  segurar: undefined as undefined | ((b: { positionSec: number }) => Promise<void> | undefined),
  /** Faz o PUT falhar na rede. */
  falhar: undefined as undefined | ((b: { positionSec: number }) => boolean),
};
const isServerCode = () => new Error().stack!.includes('/server/');

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-e2e-'));
  for (const c of ['Curso A', 'Curso B']) {
    const m = path.join(root, c, 'Módulo 01');
    fs.mkdirSync(m, { recursive: true });
    fs.writeFileSync(path.join(m, 'M01V01 - Um.mp4'), 'x');
    fs.writeFileSync(path.join(m, 'M01V02 - Dois.mp4'), 'y');
  }
  const db = openDb(':memory:');
  const scan = new ScanService({ root, db, probe: { probe: async () => ({ durationSec: 600, indexAtEnd: false }) } });
  app = await buildApp({ db, scan, coursesRoot: root });
  await scan.run();
  // Relógio do "aparelho": tudo fora do código do servidor enxerga o desvio.
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + (isServerCode() ? 0 : net.skew));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const corpo = method === 'PUT' ? (JSON.parse(String(init!.body)) as { positionSec: number }) : undefined;
    const portao = corpo && net.segurar?.(corpo);
    if (portao) await portao;
    if (net.offline || (corpo && net.falhar?.(corpo))) throw new TypeError('Failed to fetch');
    if (method === 'PUT' && net.ignorarPut) {
      const o = net.ignorarPut(JSON.parse(String(init!.body)));
      if (o) return { ok: true, status: 200, statusText: 'OK', json: async () => o };
    }
    const r = await app.inject({
      method: method as 'GET' | 'PUT',
      url,
      payload: init?.body as string | undefined,
      headers: init?.body ? { 'content-type': 'application/json' } : {},
    });
    return { ok: r.statusCode < 400, status: r.statusCode, statusText: r.statusMessage, json: async () => r.json() };
  });
});
afterAll(async () => {
  await app.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  net.skew = 0;
  net.ignorarPut = undefined;
  net.offline = false;
  net.segurar = undefined;
  net.falhar = undefined;
});

const lesson = async (id: number) => (await app.inject({ method: 'GET', url: `/api/lessons/${id}` })).json() as { positionSec: number; completed: boolean };
const library = async () => (await app.inject({ method: 'GET', url: '/api/library' })).json() as { name: string; continueLessonId: number | null }[];
const putSrv = (id: number, body: object) => app.inject({ method: 'PUT', url: `/api/progress/${id}`, payload: body });
const video = () => document.querySelector('video') as HTMLVideoElement;
const tick = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
function at(v: HTMLVideoElement, t: number) {
  Object.defineProperty(v, 'currentTime', { writable: true, configurable: true, value: t });
  Object.defineProperty(v, 'duration', { writable: true, configurable: true, value: 600 });
}
async function open(id: number, title: string) {
  renderRoute(<ToastProvider><LessonPage /></ToastProvider>, '/aula/:id', `/aula/${id}`);
  await screen.findByRole('heading', { level: 1, name: title });
  await tick();
  at(video(), 0);
  fireEvent.loadedMetadata(video());
}
async function assistirAte(t: number) {
  at(video(), t);
  fireEvent.pause(video());
  await tick();
}

describe('relógio do aparelho errado (servidor real)', () => {
  it('aparelho 3 h ATRASADO: a gravação é aceita e Concluir funciona', async () => {
    await putSrv(1, { positionSec: 50, durationSec: 600, observedAgoMs: 0 }); // outro aparelho, relógio certo
    net.skew = -3 * H;
    await open(1, 'Um');
    for (const t of [120, 240, 480]) await assistirAte(t);
    expect((await lesson(1)).positionSec).toBe(480);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(async () => expect((await lesson(1)).completed).toBe(true));
    expect(screen.queryByText(/Não foi possível/)).toBeNull();
    expect(localStorage.getItem('estudos.pendente.1')).toBeNull();
  });

  it('aparelho 3 h ADIANTADO não congela o servidor contra um aparelho correto que grava depois', async () => {
    net.skew = 3 * H;
    await open(2, 'Dois');
    await assistirAte(100);
    expect((await lesson(2)).positionSec).toBe(100);
    cleanup();
    net.skew = 0;
    await open(2, 'Dois');
    await assistirAte(200);
    expect((await lesson(2)).positionSec).toBe(200);
  });

  it('reenvio de pendente de 1 h atrás perde para um ponto mais novo de outro aparelho', async () => {
    expect((await putSrv(2, { positionSec: 100, durationSec: 600, observedAgoMs: 0 })).statusCode).toBe(200);
    localStorage.setItem('estudos.pendente.2', JSON.stringify({ positionSec: 500, durationSec: 600, atualizadoEm: realNow() - H }));
    await open(2, 'Dois');
    await waitFor(() => expect(localStorage.getItem('estudos.pendente.2')).toBeNull());
    expect((await lesson(2)).positionSec).toBe(100);
  });

  it('"Continuar" e a ordem da Biblioteca seguem o estudo mais recente, mesmo com relógio atrasado', async () => {
    const lib = await library();
    const a = lib.find((c) => c.name === 'Curso A')!.continueLessonId!;
    const b = lib.find((c) => c.name === 'Curso B')!.continueLessonId!;
    await putSrv(a, { positionSec: 50, durationSec: 600, observedAgoMs: 60_000 });
    net.skew = -3 * H;
    const idB = b + 1; // a 2ª aula de B, estudada agora no aparelho atrasado
    await open(idB, 'Dois');
    await assistirAte(70);
    const depois = await library();
    expect(depois[0].name).toBe('Curso B');
    expect(depois[0].continueLessonId).toBe(idB);
  });

  it('se o servidor devolver conclusão diferente da pedida, avisa e não reverte calado', async () => {
    await putSrv(1, { positionSec: 10, durationSec: 600, completed: true, observedAgoMs: 0 });
    await open(1, 'Um');
    net.ignorarPut = (b) => (b.completed === false ? { positionSec: 10, durationSec: 600, completed: true } : undefined);
    fireEvent.click(await screen.findByRole('button', { name: 'Desmarcar como concluída' }));
    expect(await screen.findByText('Não foi possível alterar a conclusão. Tente de novo.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });
});

describe('reenvio automático (servidor real, backoff de 100 ms)', () => {
  const faixa = () => screen.queryByText(/Não foi possível salvar o progresso/);

  it('falha nova durante o reenvio agenda outra tentativa: o ponto chega, sem faixa e sem pendente', async () => {
    vi.mocked(backoffMs).mockReturnValue(100);
    await open(2, 'Dois');
    net.offline = true;
    await assistirAte(150);
    expect(await screen.findByText(/Não foi possível salvar o progresso/)).toBeInTheDocument();
    let soltar!: () => void;
    net.offline = false;
    net.segurar = (b) => (b.positionSec === 150 ? new Promise<void>((r) => (soltar = r)) : undefined);
    net.falhar = (b) => b.positionSec === 170; // oscilação: a pausa seguinte falha
    await tick(250); // o backoff dispara o reenvio de 150, que fica em voo
    await assistirAte(170);
    net.segurar = undefined;
    net.falhar = undefined; // rede estável daqui em diante
    soltar();
    await waitFor(async () => expect((await lesson(2)).positionSec).toBe(170), { timeout: 3000 });
    await waitFor(() => expect(faixa()).toBeNull(), { timeout: 3000 });
    expect(localStorage.getItem('estudos.pendente.2')).toBeNull();
  });

  it('localStorage que não grava + rede fora: a faixa fica, o reenvio vem da memória e o aviso de sucesso só vem depois', async () => {
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.startsWith('estudos.pendente.')) throw new DOMException('cheio', 'QuotaExceededError');
      return original.call(this, k, v);
    });
    await open(2, 'Dois');
    const antes = (await lesson(2)).positionSec;
    net.offline = true;
    await assistirAte(antes + 77);
    expect(await screen.findByText(/Não foi possível salvar o progresso/)).toBeInTheDocument();
    await tick(450); // várias tentativas de backoff com a rede fora
    expect(faixa()).toBeInTheDocument();
    expect(screen.queryByText('Progresso salvo')).toBeNull();
    net.offline = false;
    await waitFor(async () => expect((await lesson(2)).positionSec).toBe(antes + 77), { timeout: 3000 });
    expect(await screen.findByText('Progresso salvo')).toBeInTheDocument();
    await waitFor(() => expect(faixa()).toBeNull());
    vi.mocked(Storage.prototype.setItem).mockRestore();
  });
});
