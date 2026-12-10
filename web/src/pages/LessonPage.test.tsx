// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import { ShortcutsHelpContext } from '../components/ShortcutsDialog';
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
      expect(JSON.parse(String(put!.init!.body))).toEqual({ positionSec: 120, durationSec: 600, completed: true, observedAgoMs: expect.any(Number) });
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
    expect(JSON.parse(String(put.init!.body))).toEqual({ positionSec: 10, durationSec: 120, completed: true, observedAgoMs: expect.any(Number) });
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

  it('percentual otimista arredonda para baixo, como o servidor (364 de 365 não vira 100%)', async () => {
    stubMatchMedia(true);
    const grande = { ...fullCourse, totalLessons: 365, completedLessons: 363, percent: (363 * 100) / 365 };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
      if (url === '/api/lessons/2') return ok({ ...lesson, title: 'Aula 2' });
      if (url === '/api/courses/5') return ok(grande);
      if (url === '/api/progress/2') return new Promise(() => {}); // o PUT não responde: vale o otimista
      return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
    }));
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByText(/363\/365/);
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    expect(await screen.findByText('99% · 364/365')).toBeInTheDocument();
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

describe('LessonPage: fim da aula e troca para a próxima', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /** Aulas 1..5 do curso `fullCourse`; `over` ajusta uma aula (ex.: nextId). */
  function stubLessons(over: Record<number, Record<string, unknown>> = {}) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const ids = [1, 2, 3, 4, 5];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        const m = /^\/api\/lessons\/(\d+)$/.exec(url);
        if (m) {
          const id = Number(m[1]);
          if (!ids.includes(id)) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
          return ok({
            ...lesson, id, title: `Aula ${id}`, groupName: id <= 3 ? 'Módulo 01' : 'Módulo 02', positionSec: 0,
            prevId: id > 1 ? id - 1 : null, nextId: id < 5 ? id + 1 : null, attachments: [], groupAttachments: [], ...over[id],
          });
        }
        if (url === '/api/courses/5') return ok(fullCourse);
        if (url.startsWith('/api/progress/')) return ok({ positionSec: 0, durationSec: 600, completed: false });
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    return calls;
  }
  const putsFor = (calls: { url: string; init?: RequestInit }[], id: number) =>
    calls.filter((c) => c.url === `/api/progress/${id}`).map((c) => JSON.parse(String(c.init!.body)));
  /** Espera a aula e a árvore do curso (a posição "Aula x de y" só aparece com a árvore carregada). */
  const openLesson = async (title: string) => {
    await screen.findByRole('heading', { name: title });
    await screen.findByText(/· Aula \d+ de \d+/);
  };
  const theVideo = () => document.querySelector('video') as HTMLVideoElement;
  const prepare = (v: HTMLVideoElement, currentTime: number, duration = 600) => {
    Object.defineProperty(v, 'currentTime', { writable: true, configurable: true, value: currentTime });
    Object.defineProperty(v, 'duration', { writable: true, configurable: true, value: duration });
    Object.defineProperty(v, 'playbackRate', { writable: true, configurable: true, value: 1 });
  };

  it('ao terminar, mostra o cartão com a próxima aula (título da árvore) e a contagem', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    const card = screen.getByRole('group', { name: 'Fim da aula' });
    expect(within(card).getByText('Aula 2', { selector: '.endcard-title' })).toBeInTheDocument();
    expect(within(card).getByText('Próxima aula em 8 s')).toBeInTheDocument();
  });

  it('"Ir agora" abre a aula do nextId do servidor (que já pula ausentes) com autoplay, no mesmo <video>', async () => {
    const calls = stubLessons({ 2: { nextId: 4 } }); // a aula 3 está ausente: o servidor pula
    const play = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
    renderApp(<LessonPage />, '/aula/2');
    await openLesson('Aula 2');
    const video = theVideo();
    prepare(video, 600);
    fireEvent.ended(video);
    fireEvent.click(screen.getByRole('button', { name: 'Ir agora' }));
    expect(await screen.findByRole('heading', { name: 'Aula 4' })).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/lessons/4')).toBe(true);
    expect(calls.some((c) => c.url === '/api/lessons/3')).toBe(false);
    expect(theVideo()).toBe(video);
    expect(video).toHaveAttribute('src', '/media/4');
    expect(screen.queryByRole('group', { name: 'Fim da aula' })).toBeNull();
    fireEvent.loadedMetadata(video);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('a contagem de 8 s navega sozinha para a próxima aula', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    vi.useFakeTimers();
    fireEvent.ended(theVideo());
    for (let i = 0; i < 8; i++) act(() => void vi.advanceTimersByTime(1000));
    vi.useRealTimers();
    expect(await screen.findByRole('heading', { name: 'Aula 2' })).toBeInTheDocument();
  });

  it('cancelar a contagem mantém a aula', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    vi.useFakeTimers();
    fireEvent.ended(theVideo());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    for (let i = 0; i < 10; i++) act(() => void vi.advanceTimersByTime(1000));
    vi.useRealTimers();
    expect(screen.getByRole('heading', { name: 'Aula 1' })).toBeInTheDocument();
  });

  it('a contagem recomeça em 8 s na aula seguinte', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    vi.useFakeTimers();
    fireEvent.ended(theVideo());
    for (let i = 0; i < 3; i++) act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByText('Próxima aula em 5 s')).toBeInTheDocument();
    vi.useRealTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ir agora' }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    fireEvent.loadedMetadata(theVideo());
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    expect(screen.getByText('Próxima aula em 8 s')).toBeInTheDocument();
  });

  it('fim de módulo: avisa o módulo que terminou e o próximo', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/3');
    await openLesson('Aula 3');
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    expect(screen.getByText('Fim do módulo Módulo 01')).toBeInTheDocument();
    expect(screen.getByText('Próximo módulo · Módulo 02')).toBeInTheDocument();
  });

  it('fim do curso: mensagem e links, sem contagem', async () => {
    stubLessons({ 5: { nextId: null } });
    renderApp(<LessonPage />, '/aula/5');
    await openLesson('Aula 5');
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    expect(screen.getByText('Você chegou ao fim do curso')).toBeInTheDocument();
    expect(screen.getByText('Faltam 4 aulas não concluídas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao curso' })).toHaveAttribute('href', '/curso/5');
    expect(screen.queryByText(/Próxima aula em/)).toBeNull();
  });

  it('trocar de aula não regride o progresso: envia o da anterior e só grava a nova depois do seek', async () => {
    const calls = stubLessons({ 2: { positionSec: 100 } });
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    const video = theVideo();
    prepare(video, 500);
    fireEvent.timeUpdate(video); // ponto visto, ainda sem envio (intervalo de 10 s)
    prepare(video, 0); // o navegador zera ao trocar o src
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    await waitFor(() => expect(putsFor(calls, 1)).toEqual([{ positionSec: 500, durationSec: 600, observedAgoMs: expect.any(Number) }]));

    // eventos da fonte nova antes do loadedmetadata não gravam 0 na aula 2
    fireEvent.timeUpdate(video);
    fireEvent.pause(video);
    expect(putsFor(calls, 2)).toEqual([]);

    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(97);
    fireEvent.pause(video);
    await waitFor(() => expect(putsFor(calls, 2)).toEqual([{ positionSec: 97, durationSec: 600, observedAgoMs: expect.any(Number) }]));
  });

  it('a aula concluída com ≥ 90% recomeça do zero ao ser aberta pelo cartão de fim', async () => {
    stubLessons({ 2: { completed: true, positionSec: 580 } });
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    fireEvent.click(screen.getByRole('button', { name: 'Ir agora' }));
    await openLesson('Aula 2');
    prepare(theVideo(), 0);
    fireEvent.loadedMetadata(theVideo());
    expect(theVideo().currentTime).toBe(0);
  });

  it('mantém a velocidade escolhida ao passar para a próxima aula', async () => {
    stubLessons();
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    const video = theVideo();
    prepare(video, 0);
    fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('link', { name: /Próxima/ }));
    await screen.findByRole('heading', { name: 'Aula 2' });
    video.playbackRate = 1; // o navegador volta a 1x ao trocar o src
    fireEvent.loadedMetadata(video);
    expect(video.playbackRate).toBe(1.5);
    expect((screen.getByLabelText(/Velocidade/) as HTMLSelectElement).value).toBe('1.5');
  });

  it('"Assistir de novo" volta ao início e toca', async () => {
    stubLessons();
    const play = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
    renderApp(<LessonPage />, '/aula/1');
    await openLesson('Aula 1');
    prepare(theVideo(), 600);
    fireEvent.ended(theVideo());
    fireEvent.click(screen.getByRole('button', { name: 'Assistir de novo' }));
    expect(theVideo().currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: 'Fim da aula' })).toBeNull();
  });
});

describe('LessonPage: feedback e resiliência', () => {
  afterEach(() => {
    cleanup(); // o desmonte envia o progresso: precisa acontecer antes de restaurar o fetch e limpar o storage
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /** PUT controlável: `put` decide a resposta (ou lança para simular queda de rede). */
  function stubPut(put: (body: Record<string, unknown>) => unknown) {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        if (url === '/api/lessons/2') return ok({ ...lesson, title: 'Aula 2' });
        if (url === '/api/courses/5') return ok(fullCourse);
        if (url === '/api/progress/2') return ok(put(JSON.parse(String(init!.body))));
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    return { puts: () => calls.filter((c) => c.url === '/api/progress/2').map((c) => JSON.parse(String(c.init!.body))) };
  }
  const setVideo = (v: HTMLVideoElement, currentTime: number, duration: number) => {
    Object.defineProperty(v, 'currentTime', { writable: true, configurable: true, value: currentTime });
    Object.defineProperty(v, 'duration', { writable: true, configurable: true, value: duration });
  };
  const pauseAt = async (pos: number) => {
    await screen.findByRole('heading', { name: 'Aula 2' });
    const video = document.querySelector('video') as HTMLVideoElement;
    setVideo(video, pos, 600);
    fireEvent.loadedMetadata(video);
    setVideo(video, pos, 600);
    fireEvent.pause(video);
  };

  it('conclusão automática mostra o toast e "Desfazer" envia completed=false e reverte', async () => {
    stubMatchMedia(true);
    let n = 0;
    const { puts } = stubPut((b) => {
      n += 1;
      return n === 1 ? { positionSec: 590, durationSec: 600, completed: true } : { ...b, completed: false };
    });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await pauseAt(590);
    expect(await screen.findByText('Aula concluída automaticamente')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(puts().some((b) => b.completed === false)).toBe(true));
    expect(await screen.findByRole('button', { name: 'Marcar como concluída' })).toBeInTheDocument();
    const lateral = screen.getByRole('complementary', { name: 'Conteúdo do curso' });
    expect(within(lateral).queryByRole('link', { name: /Concluída: Aula 2/ })).toBeNull();
    expect(screen.queryByText('Aula concluída automaticamente')).toBeNull();
  });

  it('Desfazer que falha restaura a conclusão e avisa', async () => {
    stubMatchMedia(true);
    let n = 0;
    stubPut((b) => {
      n += 1;
      if (n === 1) return { positionSec: 590, durationSec: 600, completed: true };
      throw new Error(`rede ${String(b.completed)}`);
    });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await pauseAt(590);
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByText(/não foi alterada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });

  it('concluir manualmente não dispara o toast de conclusão automática', async () => {
    stubMatchMedia(true);
    stubPut(() => ({ positionSec: 120, durationSec: 600, completed: true }));
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    await screen.findByRole('button', { name: 'Desmarcar como concluída' });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('Aula concluída automaticamente')).toBeNull();
  });

  it('falha de rede grava o pendente, mostra o banner e reenvia ao voltar a conexão', async () => {
    stubMatchMedia(true);
    let down = true;
    const { puts } = stubPut(() => {
      if (down) throw new Error('rede');
      return { positionSec: 300, durationSec: 600, completed: false };
    });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await pauseAt(300);
    expect(await screen.findByText(/Não foi possível salvar o progresso\. Nova tentativa/)).toBeInTheDocument();
    const salvo = JSON.parse(localStorage.getItem('estudos.pendente.2')!);
    expect(salvo).toMatchObject({ positionSec: 300, durationSec: 600 });
    expect(typeof salvo.atualizadoEm).toBe('number');

    down = false;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(localStorage.getItem('estudos.pendente.2')).toBeNull());
    expect(puts().at(-1)).toEqual({ positionSec: 300, durationSec: 600, observedAgoMs: expect.any(Number) }); // reenvia com a idade da observação
    await waitFor(() => expect(screen.queryByText(/Nova tentativa/)).toBeNull());
    expect(await screen.findByText('Progresso salvo')).toBeInTheDocument();
  });

  it('tenta de novo sozinha com backoff', async () => {
    stubMatchMedia(true);
    let down = true;
    const { puts } = stubPut(() => {
      if (down) throw new Error('rede');
      return { positionSec: 300, durationSec: 600, completed: false };
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await pauseAt(300);
    await screen.findByText(/Nova tentativa/);
    const antes = puts().length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(puts().length).toBe(antes + 1); // ainda fora do ar
    expect(localStorage.getItem('estudos.pendente.2')).not.toBeNull();
    down = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_100);
    });
    expect(localStorage.getItem('estudos.pendente.2')).toBeNull();
  });

  it('ao abrir a aula, envia os pendentes de qualquer aula e apaga as chaves', async () => {
    stubMatchMedia(true);
    localStorage.setItem('estudos.pendente.2', JSON.stringify({ positionSec: 77, durationSec: 600, atualizadoEm: 1 }));
    localStorage.setItem('estudos.pendente.9', JSON.stringify({ positionSec: 5, durationSec: 100, atualizadoEm: 1 }));
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${url} ${String(init?.body ?? '')}`);
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        if (url === '/api/lessons/2') return ok({ ...lesson, title: 'Aula 2' });
        if (url === '/api/courses/5') return ok(fullCourse);
        if (url.startsWith('/api/progress/')) return ok({ positionSec: 1, durationSec: 1, completed: false });
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await waitFor(() => expect(localStorage.length).toBe(0));
    expect(calls.some((c) => /^PUT \/api\/progress\/2 \{"positionSec":77,"durationSec":600,"observedAgoMs":\d+\}$/.test(c))).toBe(true);
    expect(calls.some((c) => /^PUT \/api\/progress\/9 \{"positionSec":5,"durationSec":100,"observedAgoMs":\d+\}$/.test(c))).toBe(true);
  });

  it('localStorage que lança erro não quebra a falha de salvamento', async () => {
    stubMatchMedia(true);
    stubPut(() => {
      throw new Error('rede');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cota');
    });
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await pauseAt(300);
    expect(await screen.findByText(/Nova tentativa/)).toBeInTheDocument();
  });

  it('offline mostra a faixa "Sem conexão" (status) e some ao voltar', async () => {
    stubMatchMedia(true);
    stubPut(() => ({ positionSec: 120, durationSec: 600, completed: false }));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    await screen.findByRole('heading', { name: 'Aula 2' });
    expect(screen.queryByText(/Sem conexão/)).toBeNull();
    online.mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    const faixa = screen.getByText('Sem conexão. O progresso será salvo quando voltar.');
    expect(faixa.closest('[role="status"]')).not.toBeNull();
    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(screen.queryByText(/Sem conexão/)).toBeNull());
  });
});

describe('LessonPage: teclado, anúncio e Media Session', () => {
  const aula = (id: number, o: Record<string, unknown> = {}) => ({
    ...lesson,
    id,
    title: id === 2 ? 'Segunda aula' : id === 3 ? 'Terceira aula' : 'Primeira aula',
    prevId: id > 1 ? id - 1 : null,
    nextId: id < 3 ? id + 1 : null,
    attachments: [],
    groupAttachments: [],
    ...o,
  });
  function stubAulas() {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
        const m = /^\/api\/lessons\/(\d)$/.exec(url);
        if (m) return ok(aula(Number(m[1])));
        if (url === '/api/courses/5') return ok(course);
        if (url.startsWith('/api/progress/')) return ok({ positionSec: 120, durationSec: 600, completed: true });
        return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      }),
    );
    return calls;
  }
  function Probe() {
    const l = useLocation();
    return <output data-testid="loc">{l.pathname + l.search}</output>;
  }
  const montar = (url = '/aula/2', ajuda: () => void = () => {}) =>
    renderApp(
      <ShortcutsHelpContext.Provider value={ajuda}>
        <LessonPage />
        <Probe />
      </ShortcutsHelpContext.Provider>,
      url,
    );
  const tecla = (key: string, init: KeyboardEventInit = {}) =>
    fireEvent.keyDown(document.body, { key, ...init });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    Reflect.deleteProperty(navigator, 'mediaSession');
    vi.unstubAllGlobals();
  });

  it('K toca e pausa o vídeo da aula', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const video = document.querySelector('video') as HTMLVideoElement;
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    Object.defineProperty(video, 'play', { value: play, configurable: true });
    Object.defineProperty(video, 'pause', { value: pause, configurable: true });
    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    tecla('k');
    expect(play).toHaveBeenCalledTimes(1);
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    tecla('k');
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('Shift+> muda a velocidade e persiste; o rótulo central aparece', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const video = document.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(video, 'playbackRate', { writable: true, value: 1 });
    tecla('>', { shiftKey: true });
    expect(video.playbackRate).toBe(1.25);
    fireEvent.rateChange(video);
    expect(localStorage.getItem('estudos.velocidade')).toBe('1.25');
    expect(document.querySelector('.rate-label')).toHaveTextContent('1,25x');
  });

  it('? pede a ajuda de atalhos', async () => {
    stubAulas();
    const ajuda = vi.fn();
    montar('/aula/2', ajuda);
    await screen.findByRole('heading', { name: 'Segunda aula' });
    tecla('?', { shiftKey: true });
    expect(ajuda).toHaveBeenCalledTimes(1);
  });

  it('atalhos não disparam ao digitar em um campo', async () => {
    stubAulas();
    const ajuda = vi.fn();
    montar('/aula/2', ajuda);
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const campo = document.createElement('input');
    document.body.appendChild(campo);
    campo.focus();
    fireEvent.keyDown(campo, { key: '?', shiftKey: true });
    fireEvent.keyDown(campo, { key: 't' });
    campo.remove();
    expect(ajuda).not.toHaveBeenCalled();
    expect(document.querySelector('.lesson-page')).not.toHaveAttribute('data-teatro', 'true');
  });

  it('T alterna o modo teatro e persiste em estudos.teatro', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const pagina = document.querySelector('.lesson-page') as HTMLElement;
    expect(pagina).toHaveAttribute('data-teatro', 'false');
    tecla('t');
    expect(pagina).toHaveAttribute('data-teatro', 'true');
    expect(localStorage.getItem('estudos.teatro')).toBe('true');
    expect(screen.getByRole('button', { name: /modo teatro/i })).toHaveAttribute('aria-pressed', 'true');
    tecla('t');
    expect(pagina).toHaveAttribute('data-teatro', 'false');
    expect(localStorage.getItem('estudos.teatro')).toBe('false');
  });

  it('o botão "Modo teatro" alterna e a preferência salva vale na próxima visita', async () => {
    stubAulas();
    const a = montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    fireEvent.click(screen.getByRole('button', { name: /modo teatro/i }));
    expect(localStorage.getItem('estudos.teatro')).toBe('true');
    a.unmount();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    expect(document.querySelector('.lesson-page')).toHaveAttribute('data-teatro', 'true');
  });

  it('o botão "Modo teatro" fica na barra do player, ao lado dos outros controles', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const botoes = screen.getAllByRole('button', { name: /modo teatro/i });
    expect(botoes).toHaveLength(1);
    expect(botoes[0].closest('.player-toolbar')).not.toBeNull();
    expect(botoes[0]).toHaveAttribute('aria-pressed', 'false');
  });

  it('Shift+N e Shift+P navegam para a próxima (com ?play=1) e a anterior', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    tecla('N', { shiftKey: true });
    expect(await screen.findByRole('heading', { name: 'Terceira aula' })).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('/aula/3?play=1');
    tecla('N', { shiftKey: true }); // última aula: sem próxima
    expect(screen.getByTestId('loc')).toHaveTextContent('/aula/3?play=1');
    tecla('P', { shiftKey: true });
    expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('/aula/2');
  });

  it('Shift+C marca a aula como concluída', async () => {
    const calls = stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    tecla('C', { shiftKey: true });
    await waitFor(() => expect(calls.some((c) => c.url === '/api/progress/2')).toBe(true));
    const put = calls.find((c) => c.url === '/api/progress/2')!;
    expect(JSON.parse(String(put.init!.body)).completed).toBe(true);
  });

  it('anuncia o título da nova aula numa região viva educada, sem anunciar a carga inicial', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const regiao = document.querySelector('.lesson-announcer') as HTMLElement;
    expect(regiao).toHaveAttribute('aria-live', 'polite');
    expect(regiao).toBeEmptyDOMElement();
    // Com o foco no player (o caso de quem usa o teclado no vídeo) o anúncio é pela região viva; fora do player
    // o foco vai para o h1 (ver LessonPage.focus.test.tsx).
    const video = document.querySelector('video') as HTMLVideoElement;
    video.tabIndex = 0;
    video.focus();
    tecla('N', { shiftKey: true });
    await screen.findByRole('heading', { name: 'Terceira aula' });
    await waitFor(() => expect(regiao).toHaveTextContent('Aula: Terceira aula'));
  });

  it('o anúncio não rouba o foco do vídeo nem do que o usuário focou', async () => {
    stubAulas();
    montar();
    await screen.findByRole('heading', { name: 'Segunda aula' });
    const botao = screen.getByRole('button', { name: /modo teatro/i });
    botao.focus();
    tecla('N', { shiftKey: true });
    await screen.findByRole('heading', { name: 'Terceira aula' });
    expect(botao).toHaveFocus();
  });

  describe('Media Session', () => {
    let handlers: Record<string, ((d?: unknown) => void) | null>;
    let session: { metadata: unknown; playbackState: string; setActionHandler: ReturnType<typeof vi.fn>; setPositionState: ReturnType<typeof vi.fn> };
    beforeEach(() => {
      handlers = {};
      session = {
        metadata: null,
        playbackState: 'none',
        setActionHandler: vi.fn((a: string, h: ((d?: unknown) => void) | null) => {
          handlers[a] = h;
        }),
        setPositionState: vi.fn(),
      };
      vi.stubGlobal('MediaMetadata', class { constructor(init: object) { Object.assign(this, init); } });
      Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true });
    });

    it('define metadados (aula, curso, módulo) e navega com anterior/próxima', async () => {
      stubAulas();
      montar();
      await screen.findByRole('heading', { name: 'Segunda aula' });
      await waitFor(() => expect(session.metadata).toMatchObject({ title: 'Segunda aula', artist: 'Curso Exemplo', album: 'Módulo 01' }));
      act(() => handlers.nexttrack?.());
      expect(await screen.findByRole('heading', { name: 'Terceira aula' })).toBeInTheDocument();
      expect(screen.getByTestId('loc')).toHaveTextContent('/aula/3?play=1');
      await waitFor(() => expect(session.metadata).toMatchObject({ title: 'Terceira aula' }));
      expect(handlers.nexttrack).toBeNull(); // última aula
      act(() => handlers.previoustrack?.());
      expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    });

    it('limpa os handlers ao sair da página', async () => {
      stubAulas();
      const a = montar();
      await screen.findByRole('heading', { name: 'Segunda aula' });
      await waitFor(() => expect(handlers.play).toBeTypeOf('function'));
      a.unmount();
      expect(handlers.play).toBeNull();
      expect(handlers.seekto).toBeNull();
    });

    it('sem Media Session a página funciona normalmente', async () => {
      Reflect.deleteProperty(navigator, 'mediaSession');
      stubAulas();
      montar();
      expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    });
  });
});
