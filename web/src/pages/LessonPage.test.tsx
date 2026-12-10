// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import { renderRoute as renderPlain } from '../test-utils';
import { LessonPage } from './LessonPage';

// A página usa useToast: monta dentro do ToastProvider, como no App.
const renderRoute = (el: ReactElement, path: string, url: string) =>
  renderPlain(<ToastProvider>{el}</ToastProvider>, path, url);
const renderApp = (el: ReactElement, url: string) => renderRoute(el, '/aula/:id', url);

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
    expect(screen.getByRole('link', { name: /Roteiro\.pdf/ })).toHaveAttribute('href', '/files/11');
    expect(screen.getByRole('link', { name: /Pacote\.apkg/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/aula/1');
    expect(screen.getByRole('link', { name: /Próxima/ })).toHaveAttribute('href', '/aula/3');
  });

  it('agrupa os materiais em "Desta aula" e "Do módulo" sob um título "Materiais"', async () => {
    stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    expect(screen.getByRole('heading', { level: 2, name: 'Materiais' })).toBeInTheDocument();
    const desta = screen.getByRole('heading', { name: /^Desta aula/ }).closest('section') as HTMLElement;
    const doModulo = screen.getByRole('heading', { name: /^Do módulo/ }).closest('section') as HTMLElement;
    expect(within(desta).getByRole('link', { name: /Roteiro\.pdf/ })).toBeInTheDocument();
    expect(within(doModulo).getByRole('link', { name: /Pacote\.apkg/ })).toBeInTheDocument();
    expect(within(desta).queryByText(/Pacote/)).toBeNull();
  });

  it('o vídeo da aula pausa ao tocar um áudio anexo', async () => {
    const lessonComAudio = { ...lesson, attachments: [{ id: 13, name: 'Faixa.mp3', kind: 'audio', size: 10 }] };
    stubFetch();
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<unknown>;
    vi.stubGlobal('fetch', vi.fn((u: string, i?: RequestInit) => (u === '/api/lessons/2'
      ? Promise.resolve({ ok: true, status: 200, statusText: 'OK', json: async () => lessonComAudio })
      : base(u, i))));
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: /Ouvir/ }));
    const video = document.querySelector('video') as HTMLVideoElement;
    const pause = vi.fn();
    Object.defineProperty(video, 'pause', { value: pause, configurable: true });
    fireEvent.play(document.querySelector('audio') as HTMLAudioElement);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('sem nenhum material, a seção "Materiais" não aparece', async () => {
    stubFetch();
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<unknown>;
    vi.stubGlobal('fetch', vi.fn((u: string, i?: RequestInit) => (u === '/api/lessons/2'
      ? Promise.resolve({ ok: true, status: 200, statusText: 'OK', json: async () => ({ ...lesson, attachments: [], groupAttachments: [] }) })
      : base(u, i))));
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    expect(screen.queryByRole('heading', { name: 'Materiais' })).toBeNull();
  });

  it('?play=1 pede para tocar ao carregar; sem o parâmetro não toca', async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
    stubFetch();
    const { unmount } = renderRoute(<LessonPage />, '/aula/:id', '/aula/2?play=1');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    fireEvent.loadedMetadata(document.querySelector('video') as HTMLVideoElement);
    expect(play).toHaveBeenCalledTimes(1);
    unmount();

    play.mockClear();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Segunda aula' });
    fireEvent.loadedMetadata(document.querySelector('video') as HTMLVideoElement);
    expect(play).not.toHaveBeenCalled();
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

const l = (id: number, o: Record<string, unknown> = {}) => ({
  id, title: `Aula ${id}`, durationSec: 600, positionSec: 0, completed: false, missing: false, warnings: [], ...o,
});
const fullCourse = {
  ...course,
  totalLessons: 5,
  root: {
    id: 1, name: 'Curso Exemplo', kind: 'normal', attachments: [], lessons: [],
    groups: [
      { id: 10, name: 'Módulo 01', kind: 'normal', attachments: [], groups: [], lessons: [l(1), l(2), l(3)] },
      { id: 20, name: 'Módulo 02', kind: 'normal', attachments: [], groups: [], lessons: [l(4), l(5)] },
    ],
  },
};

function stubFull(opts: { lesson?: Record<string, unknown>; putFails?: boolean; lessonFailsOnce?: boolean } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  let lessonFailures = opts.lessonFailsOnce ? 1 : 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
      const bad = (status: number) => ({ ok: false, status, statusText: 'Erro', json: async () => ({}) });
      if (url === '/api/lessons/2') {
        if (lessonFailures > 0) {
          lessonFailures -= 1;
          return bad(500);
        }
        return ok({ ...lesson, title: 'Aula 2', ...opts.lesson });
      }
      if (url === '/api/courses/5') return ok(fullCourse);
      if (url === '/api/progress/2') return opts.putFails ? bad(500) : ok({ positionSec: 120, durationSec: 600, completed: true });
      return bad(404);
    }),
  );
  return calls;
}

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: () => {}, removeEventListener: () => {} })));
}

describe('LessonPage: layout', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra o contexto "Módulo 01 · Aula 2 de 3" calculado pela árvore do curso', async () => {
    stubFull();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByText('Módulo 01 · Aula 2 de 3')).toBeInTheDocument();
  });

  it('Anterior desabilitado na primeira aula e Próxima na última', async () => {
    stubFull({ lesson: { prevId: null, nextId: 3 } });
    const a = renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByRole('button', { name: /Anterior/ })).toBeDisabled();
    expect(screen.getByRole('link', { name: /Próxima/ })).toBeInTheDocument();
    a.unmount();
    stubFull({ lesson: { prevId: 1, nextId: null } });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByRole('button', { name: /Próxima/ })).toBeDisabled();
    expect(screen.getByRole('link', { name: /Anterior/ })).toBeInTheDocument();
  });

  it('Concluir é otimista: a aula e a lateral mudam antes de o PUT responder', async () => {
    stubMatchMedia(true);
    let release: (v: unknown) => void = () => {};
    const gate = new Promise((r) => (release = r));
    const calls = stubFull();
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<unknown>;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/progress/2') {
        calls.push({ url, init });
        await gate;
      }
      return base(url, init);
    }));
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    // PUT ainda pendente, e a interface já mudou
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
    const lateral = screen.getByRole('complementary', { name: 'Conteúdo do curso' });
    expect(within(lateral).getByRole('link', { name: /Concluída: Aula 2/ })).toBeInTheDocument();
    release(undefined);
  });

  it('se o PUT falha, reverte o Concluir e avisa', async () => {
    stubMatchMedia(true);
    stubFull({ putFails: true });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar como concluída' })).toBeInTheDocument();
    const lateral = screen.getByRole('complementary', { name: 'Conteúdo do curso' });
    expect(within(lateral).queryByRole('link', { name: /Concluída: Aula 2/ })).toBeNull();
  });

  it('desktop: a lateral marca a aula atual com aria-current', async () => {
    stubMatchMedia(true);
    stubFull();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    const lateral = await screen.findByRole('complementary', { name: 'Conteúdo do curso' });
    const atual = await within(lateral).findByRole('link', { name: /Aula 2/ });
    expect(atual).toHaveAttribute('aria-current', 'page');
    expect(within(lateral).queryByRole('region', { name: 'Neste módulo' })).toBeNull();
  });

  it('celular: "Neste módulo" lista só as aulas do módulo e não há lateral', async () => {
    stubMatchMedia(false);
    stubFull();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    const sec = await screen.findByRole('region', { name: 'Neste módulo' });
    expect(within(sec).getByRole('link', { name: /Aula 3/ })).toBeInTheDocument();
    expect(within(sec).queryByRole('link', { name: /Aula 4/ })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Conteúdo do curso' })).toBeNull();
  });

  it('erro ao carregar mostra ErrorState e "Tentar de novo" refaz a consulta', async () => {
    const calls = stubFull({ lessonFailsOnce: true });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByText('Não foi possível carregar a aula')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Aula 2' })).toBeInTheDocument();
    expect(calls.filter((c) => c.url === '/api/lessons/2')).toHaveLength(2);
  });

  it('carregando mostra um esqueleto com status', () => {
    stubFull();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(screen.getByText('Carregando aula…')).toBeInTheDocument();
  });

  it('aula com arquivo ausente mostra aviso no lugar do player', async () => {
    stubFull({ lesson: { missing: true } });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByText(/arquivo desta aula não foi encontrado/)).toBeInTheDocument();
    expect(document.querySelector('video')).toBeNull();
  });
});
