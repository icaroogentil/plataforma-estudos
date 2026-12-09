// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, renderRoute } from '../test-utils';
import { LessonPage } from './LessonPage';

const lesson = {
  id: 2,
  courseId: 5,
  courseName: 'Curso Exemplo',
  groupName: 'Módulo 01',
  title: 'Segunda aula',
  durationSec: 600,
  missing: false,
  positionSec: 120,
  completed: false,
  attachments: [{ id: 11, name: 'Roteiro.pdf', kind: 'pdf', size: 100 }],
  groupAttachments: [{ id: 12, name: 'Pacote.apkg', kind: 'arquivo', size: 100 }],
  prevId: 1,
  nextId: 3,
};
const course = {
  id: 5,
  name: 'Curso Exemplo',
  status: 'confirmado',
  missing: false,
  percent: 0,
  totalLessons: 3,
  completedLessons: 0,
  warnings: [],
  root: { id: 1, name: 'Curso Exemplo', kind: 'normal', lessons: [], attachments: [], groups: [] },
};

function stubFetch() {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
      if (url === '/api/lessons/2') return ok(lesson);
      if (url === '/api/courses/5') return ok(course);
      if (url === '/api/progress/2') return ok({ positionSec: 120, durationSec: 600, completed: true });
      return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
    }),
  );
  return calls;
}

describe('LessonPage', () => {
  it('mostra o player, os anexos e a navegação', async () => {
    stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    expect(document.querySelector('video')).toHaveAttribute('src', '/media/2');
    expect(screen.getByRole('link', { name: 'Roteiro.pdf' })).toHaveAttribute('href', '/files/11');
    expect(screen.getByRole('link', { name: 'Pacote.apkg' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/aula/1');
    expect(screen.getByRole('link', { name: /Próxima/ })).toHaveAttribute('href', '/aula/3');
  });

  it('marca como concluída enviando completed=true', async () => {
    const calls = stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(() => {
      const put = calls.find((c) => c.url === '/api/progress/2');
      expect(put).toBeDefined();
      expect(JSON.parse(String(put!.init!.body))).toEqual({ positionSec: 120, durationSec: 600, completed: true });
    });
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });

  function setVideo(video: HTMLVideoElement, currentTime: number, duration: number) {
    Object.defineProperty(video, 'currentTime', { writable: true, configurable: true, value: currentTime });
    Object.defineProperty(video, 'duration', { writable: true, configurable: true, value: duration });
  }

  it('ao marcar como concluída na aula seguinte, não usa a posição da aula anterior', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const lesson1 = { ...lesson, id: 1, title: 'Primeira aula', durationSec: 600, positionSec: 0, prevId: null, nextId: 2 };
    const lesson2 = { ...lesson, id: 2, durationSec: 120, positionSec: 10, prevId: 1, nextId: null };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        if (url === '/api/lessons/1') return ok(lesson1);
        if (url === '/api/lessons/2') return ok(lesson2);
        if (url === '/api/courses/5') return ok(course);
        if (url.startsWith('/api/progress/')) return ok({ positionSec: 0, durationSec: 0, completed: false });
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    renderApp(<LessonPage />, '/aula/1');
    expect(await screen.findByRole('heading', { name: 'Primeira aula' })).toBeInTheDocument();
    const video = document.querySelector('video') as HTMLVideoElement;
    setVideo(video, 500, 600);
    fireEvent.pause(video);
    await waitFor(() => expect(calls.some((c) => c.url === '/api/progress/1')).toBe(true));

    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/progress/2')).toBe(true));
    const put = calls.find((c) => c.url === '/api/progress/2')!;
    expect(JSON.parse(String(put.init!.body))).toEqual({ positionSec: 10, durationSec: 120, completed: true });
  });

  it('a conclusão automática recarrega o curso (lista lateral)', async () => {
    const calls = stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/courses/5')).toHaveLength(1));
    const video = document.querySelector('video') as HTMLVideoElement;
    setVideo(video, 590, 600);
    fireEvent.pause(video);
    await waitFor(() => {
      const put = calls.find((c) => c.url === '/api/progress/2');
      expect(put).toBeDefined();
      expect(JSON.parse(String(put!.init!.body)).completed).toBeUndefined();
    });
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/courses/5').length).toBeGreaterThan(1));
  });

  it('aula concluída nos últimos segundos recomeça do início', async () => {
    const done = { ...lesson, completed: true, positionSec: 580, durationSec: 600 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        if (url === '/api/lessons/2') return ok(done);
        if (url === '/api/courses/5') return ok(course);
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const video = document.querySelector('video') as HTMLVideoElement;
    setVideo(video, 0, 600);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
  });

  it('aula não concluída com 580 de 600 retoma 3 segundos antes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        if (url === '/api/lessons/2') return ok({ ...lesson, completed: false, positionSec: 580, durationSec: 600 });
        if (url === '/api/courses/5') return ok(course);
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const video = document.querySelector('video') as HTMLVideoElement;
    setVideo(video, 0, 600);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(577);
  });
});
