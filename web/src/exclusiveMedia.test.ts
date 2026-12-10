// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installExclusiveMedia } from './exclusiveMedia';

function media(tag: 'audio' | 'video') {
  const el = document.createElement(tag);
  const pause = vi.fn();
  Object.defineProperty(el, 'pause', { value: pause, configurable: true });
  document.body.appendChild(el);
  return { el, pause };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('installExclusiveMedia', () => {
  it('ao tocar uma mídia, pausa as outras (áudio e vídeo) e não a própria', () => {
    const off = installExclusiveMedia();
    const a = media('audio');
    const b = media('audio');
    const v = media('video');
    a.el.dispatchEvent(new Event('play'));
    expect(a.pause).not.toHaveBeenCalled();
    expect(b.pause).toHaveBeenCalledTimes(1);
    expect(v.pause).toHaveBeenCalledTimes(1);
    off();
  });

  it('a instalação é contada: só para de escutar quando o último desinstala', () => {
    const off1 = installExclusiveMedia();
    const off2 = installExclusiveMedia();
    const a = media('audio');
    const b = media('audio');
    off1();
    a.el.dispatchEvent(new Event('play'));
    expect(b.pause).toHaveBeenCalledTimes(1);
    off2();
    b.pause.mockClear();
    a.el.dispatchEvent(new Event('play'));
    expect(b.pause).not.toHaveBeenCalled();
  });
});
