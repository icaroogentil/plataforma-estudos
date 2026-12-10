// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayerShortcuts } from './usePlayerShortcuts';

const acoes = {
  onTheater: vi.fn(),
  onHelp: vi.fn(),
  onNext: vi.fn(),
  onPrev: vi.fn(),
  onToggleCompleted: vi.fn(),
};

function Harness({ enabled = true, children }: { enabled?: boolean; children?: React.ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  usePlayerShortcuts({ enabled, videoRef: ref, ...acoes });
  return (
    <div>
      <video ref={ref} />
      <input aria-label="campo" />
      <textarea aria-label="area" />
      <select aria-label="sel"><option>a</option></select>
      <div contentEditable suppressContentEditableWarning aria-label="editavel" tabIndex={0} />
      <button type="button">botao</button>
      <div className="endcard"><span tabIndex={0}>no cartao</span></div>
      {children}
    </div>
  );
}

function montar(enabled = true, children?: React.ReactNode) {
  render(<Harness enabled={enabled}>{children}</Harness>);
  const video = document.querySelector('video') as HTMLVideoElement;
  const estado = { paused: true, currentTime: 100, duration: 600, playbackRate: 1, muted: false };
  for (const [k, v] of Object.entries(estado)) Object.defineProperty(video, k, { writable: true, configurable: true, value: v });
  const play = vi.fn(() => Promise.resolve());
  const pause = vi.fn();
  Object.defineProperty(video, 'play', { value: play, configurable: true });
  Object.defineProperty(video, 'pause', { value: pause, configurable: true });
  return { video, play, pause };
}

function tecla(key: string, init: KeyboardEventInit = {}, alvo: EventTarget = document.body) {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  alvo.dispatchEvent(ev);
  return ev;
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'pictureInPictureEnabled');
  Reflect.deleteProperty(document, 'pictureInPictureElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

describe('usePlayerShortcuts: ações', () => {
  it('Espaço e K alternam tocar/pausar (e Espaço não rola a página)', () => {
    const { video, play, pause } = montar();
    const ev = tecla(' ');
    expect(play).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
    tecla('k');
    expect(play).toHaveBeenCalledTimes(2);
    (video as { paused: boolean }).paused = false;
    tecla('K');
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('play recusado pelo navegador não gera erro', async () => {
    const { video } = montar();
    Object.defineProperty(video, 'play', { value: () => Promise.reject(new Error('NotAllowed')), configurable: true });
    expect(() => tecla('k')).not.toThrow();
    await Promise.resolve();
  });

  it('setas voltam/avançam 5 s; J e L 10 s; respeita os limites', () => {
    const { video } = montar();
    tecla('ArrowLeft');
    expect(video.currentTime).toBe(95);
    tecla('ArrowRight');
    expect(video.currentTime).toBe(100);
    tecla('j');
    expect(video.currentTime).toBe(90);
    tecla('l');
    expect(video.currentTime).toBe(100);
    video.currentTime = 3;
    tecla('j');
    expect(video.currentTime).toBe(0);
    video.currentTime = 595;
    tecla('l');
    expect(video.currentTime).toBe(600);
  });

  it('Shift+> e Shift+< trocam de velocidade na lista 0,75–2 sem passar dos extremos', () => {
    const { video } = montar();
    tecla('>', { shiftKey: true });
    expect(video.playbackRate).toBe(1.25);
    tecla('>', { shiftKey: true });
    expect(video.playbackRate).toBe(1.5);
    tecla('<', { shiftKey: true });
    tecla('<', { shiftKey: true });
    tecla('<', { shiftKey: true });
    expect(video.playbackRate).toBe(0.75);
    tecla('<', { shiftKey: true });
    expect(video.playbackRate).toBe(0.75);
    video.playbackRate = 2;
    tecla('>', { shiftKey: true });
    expect(video.playbackRate).toBe(2);
  });

  it('velocidade fora da lista (0,5x) sobe para a próxima da lista', () => {
    const { video } = montar();
    video.playbackRate = 0.5;
    tecla('>', { shiftKey: true });
    expect(video.playbackRate).toBe(0.75);
  });

  it('0–9 vão para 0%–90% da duração', () => {
    const { video } = montar();
    tecla('0');
    expect(video.currentTime).toBe(0);
    tecla('5');
    expect(video.currentTime).toBe(300);
    tecla('9');
    expect(video.currentTime).toBe(540);
  });

  it('0–9 não fazem nada com duração inválida', () => {
    const { video } = montar();
    (video as { duration: number }).duration = Number.NaN;
    tecla('5');
    expect(video.currentTime).toBe(100);
  });

  it('M alterna mudo', () => {
    const { video } = montar();
    tecla('m');
    expect(video.muted).toBe(true);
    tecla('m');
    expect(video.muted).toBe(false);
  });

  it('F entra e sai da tela cheia', () => {
    const { video } = montar();
    const req = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, 'requestFullscreen', { value: req, configurable: true });
    tecla('f');
    expect(req).toHaveBeenCalledTimes(1);
    const sair = vi.fn(() => Promise.resolve());
    Object.defineProperty(document, 'fullscreenElement', { value: video, configurable: true });
    Object.defineProperty(document, 'exitFullscreen', { value: sair, configurable: true });
    tecla('f');
    expect(sair).toHaveBeenCalledTimes(1);
  });

  it('F sem API de tela cheia não gera erro', () => {
    montar();
    expect(() => tecla('f')).not.toThrow();
  });

  it('I alterna Picture-in-Picture quando suportado e ignora quando não', () => {
    const { video } = montar();
    const req = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, 'requestPictureInPicture', { value: req, configurable: true });
    tecla('i');
    expect(req).not.toHaveBeenCalled();
    Object.defineProperty(document, 'pictureInPictureEnabled', { value: true, configurable: true });
    tecla('i');
    expect(req).toHaveBeenCalledTimes(1);
    const sair = vi.fn(() => Promise.resolve());
    Object.defineProperty(document, 'pictureInPictureElement', { value: video, configurable: true });
    Object.defineProperty(document, 'exitPictureInPicture', { value: sair, configurable: true });
    tecla('i');
    expect(sair).toHaveBeenCalledTimes(1);
  });

  it('T, ?, Shift+N, Shift+P e Shift+C chamam os callbacks', () => {
    montar();
    tecla('t');
    expect(acoes.onTheater).toHaveBeenCalledTimes(1);
    tecla('?', { shiftKey: true });
    expect(acoes.onHelp).toHaveBeenCalledTimes(1);
    tecla('N', { shiftKey: true });
    expect(acoes.onNext).toHaveBeenCalledTimes(1);
    tecla('P', { shiftKey: true });
    expect(acoes.onPrev).toHaveBeenCalledTimes(1);
    tecla('C', { shiftKey: true });
    expect(acoes.onToggleCompleted).toHaveBeenCalledTimes(1);
  });

  it('N, P e C sem Shift não fazem nada; "/" não é registrado aqui', () => {
    montar();
    for (const k of ['n', 'p', 'c', '/']) {
      const ev = tecla(k);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(acoes.onNext).not.toHaveBeenCalled();
    expect(acoes.onPrev).not.toHaveBeenCalled();
    expect(acoes.onToggleCompleted).not.toHaveBeenCalled();
  });

  it('teclas de alternância não repetem ao segurar', () => {
    montar();
    tecla('t', { repeat: true });
    expect(acoes.onTheater).not.toHaveBeenCalled();
  });
});

describe('usePlayerShortcuts: quando não dispara', () => {
  it.each([
    ['input', 'campo'],
    ['textarea', 'area'],
    ['select', 'sel'],
    ['contenteditable', 'editavel'],
  ])('não dispara com o foco em %s', (_n, label) => {
    const { play, video } = montar();
    const alvo = document.querySelector(`[aria-label="${label}"]`) as HTMLElement;
    for (const k of ['k', ' ', 't', 'ArrowRight', '5']) tecla(k, {}, alvo);
    expect(play).not.toHaveBeenCalled();
    expect(video.currentTime).toBe(100);
    expect(acoes.onTheater).not.toHaveBeenCalled();
  });

  it('não dispara com Ctrl, Meta ou Alt', () => {
    const { play, video } = montar();
    for (const m of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const ev = tecla('k', m);
      tecla('ArrowRight', m);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(play).not.toHaveBeenCalled();
    expect(video.currentTime).toBe(100);
  });

  it('não dispara com diálogo modal aberto', () => {
    const { play } = montar(true, <dialog open><button type="button">ok</button></dialog>);
    tecla('k');
    tecla('k', {}, document.querySelector('dialog button') as HTMLElement);
    tecla('?', { shiftKey: true });
    expect(play).not.toHaveBeenCalled();
    expect(acoes.onHelp).not.toHaveBeenCalled();
  });

  it('não dispara sobre o cartão de fim', () => {
    const { play } = montar();
    tecla('k', {}, document.querySelector('.endcard span') as HTMLElement);
    tecla('t', {}, document.querySelector('.endcard span') as HTMLElement);
    expect(play).not.toHaveBeenCalled();
    expect(acoes.onTheater).not.toHaveBeenCalled();
  });

  it('Espaço com o foco em botão deixa o botão agir; outras teclas seguem funcionando', () => {
    const { play } = montar();
    const botao = document.querySelector('button') as HTMLElement;
    const ev = tecla(' ', {}, botao);
    expect(ev.defaultPrevented).toBe(false);
    expect(play).not.toHaveBeenCalled();
    tecla('k', {}, botao);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('com o <video> focado, Espaço e setas ficam com o navegador (sem duplicar), o resto funciona', () => {
    const { video, play } = montar();
    video.tabIndex = 0;
    video.focus();
    const a = tecla(' ', {}, video);
    const b = tecla('ArrowRight', {}, video);
    expect(a.defaultPrevented).toBe(false);
    expect(b.defaultPrevented).toBe(false);
    expect(play).not.toHaveBeenCalled();
    expect(video.currentTime).toBe(100);
    tecla('l', {}, video);
    expect(video.currentTime).toBe(110);
  });

  it('desligado por enabled=false', () => {
    const { play } = montar(false);
    tecla('k');
    expect(play).not.toHaveBeenCalled();
  });

  it('remove o ouvinte ao desmontar', () => {
    const { play } = montar();
    cleanup();
    tecla('k');
    expect(play).not.toHaveBeenCalled();
  });

  it('sem <video> montado não lança erro', () => {
    function Sem() {
      const ref = useRef<HTMLVideoElement>(null);
      usePlayerShortcuts({ enabled: true, videoRef: ref, ...acoes });
      return null;
    }
    render(<Sem />);
    expect(() => tecla('k')).not.toThrow();
    tecla('t');
    expect(acoes.onTheater).toHaveBeenCalledTimes(1);
  });
});
