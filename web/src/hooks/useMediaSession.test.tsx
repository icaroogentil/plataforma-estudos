// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediaSession } from './useMediaSession';

type Handler = ((d?: Record<string, unknown>) => void) | null;
let handlers: Record<string, Handler>;
let session: {
  metadata: unknown;
  playbackState: string;
  setActionHandler: ReturnType<typeof vi.fn>;
  setPositionState: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  handlers = {};
  session = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: vi.fn((a: string, h: Handler) => {
      handlers[a] = h;
    }),
    setPositionState: vi.fn(),
  };
  vi.stubGlobal(
    'MediaMetadata',
    class {
      constructor(public init: Record<string, unknown>) {
        Object.assign(this, init);
      }
    },
  );
  Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaSession');
});

function Harness(props: { enabled?: boolean; onPrev?: () => void; onNext?: () => void; title?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useMediaSession({
    enabled: props.enabled ?? true,
    videoRef: ref,
    title: props.title ?? 'Present Perfect',
    artist: 'Curso Exemplo',
    album: 'Módulo 03',
    onPrev: props.onPrev,
    onNext: props.onNext,
  });
  return <video ref={ref} />;
}

function video() {
  const v = document.querySelector('video') as HTMLVideoElement;
  const estado = { currentTime: 30, duration: 600, playbackRate: 1.5, paused: true };
  for (const [k, val] of Object.entries(estado)) Object.defineProperty(v, k, { writable: true, configurable: true, value: val });
  Object.defineProperty(v, 'play', { value: vi.fn(() => Promise.resolve()), configurable: true });
  Object.defineProperty(v, 'pause', { value: vi.fn(), configurable: true });
  return v;
}

describe('useMediaSession', () => {
  it('define metadados com título, curso, módulo e o ícone do app', () => {
    render(<Harness />);
    expect(session.metadata).toMatchObject({
      title: 'Present Perfect',
      artist: 'Curso Exemplo',
      album: 'Módulo 03',
      artwork: [
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
    });
  });

  it('atualiza os metadados quando o título muda', () => {
    const { rerender } = render(<Harness />);
    rerender(<Harness title="Outra aula" />);
    expect(session.metadata).toMatchObject({ title: 'Outra aula' });
  });

  it('registra play, pause, seek e executa no vídeo', () => {
    render(<Harness />);
    const v = video();
    handlers.play?.();
    expect(v.play).toHaveBeenCalled();
    handlers.pause?.();
    expect(v.pause).toHaveBeenCalled();
    handlers.seekbackward?.({});
    expect(v.currentTime).toBe(25);
    handlers.seekforward?.({});
    expect(v.currentTime).toBe(35);
    handlers.seekto?.({ seekTime: 120 });
    expect(v.currentTime).toBe(120);
    handlers.seekto?.({ seekTime: 9999 });
    expect(v.currentTime).toBe(600);
  });

  it('previoustrack/nexttrack só existem com destino e chamam a navegação', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const { rerender } = render(<Harness onPrev={onPrev} onNext={onNext} />);
    handlers.previoustrack?.();
    handlers.nexttrack?.();
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    rerender(<Harness onNext={onNext} />);
    expect(handlers.previoustrack).toBeNull();
    expect(handlers.nexttrack).toBeTypeOf('function');
  });

  it('setPositionState em timeupdate, ratechange e seeked', () => {
    render(<Harness />);
    const v = video();
    fireEvent.timeUpdate(v);
    expect(session.setPositionState).toHaveBeenLastCalledWith({ duration: 600, playbackRate: 1.5, position: 30 });
    v.currentTime = 40;
    fireEvent.seeked(v);
    expect(session.setPositionState).toHaveBeenLastCalledWith({ duration: 600, playbackRate: 1.5, position: 40 });
    (v as { playbackRate: number }).playbackRate = 2;
    fireEvent.rateChange(v);
    expect(session.setPositionState).toHaveBeenLastCalledWith({ duration: 600, playbackRate: 2, position: 40 });
  });

  it('setPositionState não lança nem é chamado com duração inválida (NaN, Infinity, 0)', () => {
    render(<Harness />);
    const v = video();
    for (const d of [Number.NaN, Infinity, 0]) {
      (v as { duration: number }).duration = d;
      expect(() => fireEvent.seeked(v)).not.toThrow();
    }
    expect(session.setPositionState).not.toHaveBeenCalled();
  });

  it('engole a exceção do navegador em setPositionState', () => {
    session.setPositionState.mockImplementation(() => {
      throw new TypeError('x');
    });
    render(<Harness />);
    expect(() => fireEvent.seeked(video())).not.toThrow();
  });

  it('limpa handlers, metadados e ouvintes ao desmontar', () => {
    const { unmount } = render(<Harness onNext={() => {}} />);
    const v = video();
    unmount();
    for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack']) {
      expect(handlers[a]).toBeNull();
    }
    expect(session.metadata).toBeNull();
    session.setPositionState.mockClear();
    fireEvent.seeked(v);
    expect(session.setPositionState).not.toHaveBeenCalled();
  });

  it('enabled=false não registra nada', () => {
    render(<Harness enabled={false} />);
    expect(session.metadata).toBeNull();
    expect(session.setActionHandler).not.toHaveBeenCalled();
  });

  it('ação não suportada pelo navegador não derruba o hook', () => {
    session.setActionHandler.mockImplementation((a: string) => {
      if (a === 'seekto') throw new TypeError('unsupported');
    });
    expect(() => render(<Harness />)).not.toThrow();
  });

  it('sem navigator.mediaSession não faz nada e não dá erro', () => {
    Reflect.deleteProperty(navigator, 'mediaSession');
    expect(() => {
      const { unmount } = render(<Harness />);
      fireEvent.seeked(video());
      unmount();
    }).not.toThrow();
  });
});
