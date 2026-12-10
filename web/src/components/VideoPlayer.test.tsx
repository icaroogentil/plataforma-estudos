// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoPlayer } from './VideoPlayer';

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'pictureInPictureEnabled');
  Reflect.deleteProperty(document, 'pictureInPictureElement');
});

function setup(startAt: number, autoPlay = false) {
  const onProgress = vi.fn();
  render(<VideoPlayer src="/media/1" startAt={startAt} autoPlay={autoPlay} onProgress={onProgress} />);
  const video = document.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'currentTime', { writable: true, value: 0 });
  Object.defineProperty(video, 'duration', { writable: true, value: 600 });
  Object.defineProperty(video, 'playbackRate', { writable: true, value: 1 });
  return { video, onProgress };
}

describe('VideoPlayer', () => {
  it('retoma 3 segundos antes do ponto salvo', () => {
    const { video } = setup(100);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(97);
  });

  it('não vai para tempo negativo', () => {
    const { video } = setup(2);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
  });

  it('não mexe no ponto quando não há progresso salvo', () => {
    const { video } = setup(0);
    video.currentTime = 5;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(5);
  });

  it('envia o progresso ao pausar e ao terminar', () => {
    const { video, onProgress } = setup(100);
    fireEvent.loadedMetadata(video);
    fireEvent.pause(video);
    expect(onProgress).toHaveBeenCalledWith(97, 600);
    fireEvent.ended(video);
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it('muda a velocidade de reprodução', () => {
    const { video } = setup(0);
    fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '1.5' } });
    expect(video.playbackRate).toBe(1.5);
  });
});

describe('VideoPlayer: controles extras', () => {
  it('voltar 5 s e avançar 10 s respeitam 0 e a duração', () => {
    const { video } = setup(0);
    video.currentTime = 3;
    fireEvent.click(screen.getByRole('button', { name: 'Voltar 5 segundos' }));
    expect(video.currentTime).toBe(0);
    video.currentTime = 20;
    fireEvent.click(screen.getByRole('button', { name: 'Voltar 5 segundos' }));
    expect(video.currentTime).toBe(15);
    fireEvent.click(screen.getByRole('button', { name: 'Avançar 10 segundos' }));
    expect(video.currentTime).toBe(25);
    video.currentTime = 595;
    fireEvent.click(screen.getByRole('button', { name: 'Avançar 10 segundos' }));
    expect(video.currentTime).toBe(600);
  });

  it('oferece 0,75x a 2x e começa em 1x', () => {
    setup(0);
    const select = screen.getByLabelText(/Velocidade/) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['0.75', '1', '1.25', '1.5', '1.75', '2']);
    expect(select.value).toBe('1');
  });

  it('salva a velocidade e a restaura em outra montagem', () => {
    const first = setup(0);
    fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '1.5' } });
    expect(localStorage.getItem('estudos.velocidade')).toBe('1.5');
    expect(first.video.playbackRate).toBe(1.5);
    document.body.innerHTML = '';

    const second = setup(0);
    fireEvent.loadedMetadata(second.video);
    expect(second.video.playbackRate).toBe(1.5);
    expect((screen.getByLabelText(/Velocidade/) as HTMLSelectElement).value).toBe('1.5');
  });

  it('reaplica a velocidade salva quando o navegador a zera em loadedmetadata', () => {
    localStorage.setItem('estudos.velocidade', '2');
    const { video } = setup(0);
    video.playbackRate = 1;
    fireEvent.loadedMetadata(video);
    expect(video.playbackRate).toBe(2);
  });

  it('ratechange externo atualiza o seletor e a preferência', () => {
    const { video } = setup(0);
    video.playbackRate = 1.75;
    fireEvent.rateChange(video);
    expect((screen.getByLabelText(/Velocidade/) as HTMLSelectElement).value).toBe('1.75');
    expect(localStorage.getItem('estudos.velocidade')).toBe('1.75');
  });

  it('velocidade fora da lista (ex.: 0,5x nativo) aparece no seletor', () => {
    const { video } = setup(0);
    video.playbackRate = 0.5;
    fireEvent.rateChange(video);
    expect((screen.getByLabelText(/Velocidade/) as HTMLSelectElement).value).toBe('0.5');
    expect(localStorage.getItem('estudos.velocidade')).toBe('0.5');
  });

  it('restaura volume e mudo salvos e persiste mudanças (volumechange)', () => {
    localStorage.setItem('estudos.volume', '0.3');
    localStorage.setItem('estudos.mudo', 'true');
    const { video } = setup(0);
    fireEvent.loadedMetadata(video);
    expect(video.volume).toBeCloseTo(0.3);
    expect(video.muted).toBe(true);

    video.volume = 0.8;
    video.muted = false;
    fireEvent.volumeChange(video);
    expect(localStorage.getItem('estudos.volume')).toBe('0.8');
    expect(localStorage.getItem('estudos.mudo')).toBe('false');
  });
});

describe('VideoPlayer: Picture-in-Picture', () => {
  it('não mostra o botão quando o navegador não suporta', () => {
    setup(0);
    expect(screen.queryByRole('button', { name: /Picture-in-Picture/ })).not.toBeInTheDocument();
  });

  it('alterna entrar e sair do PiP e ignora erros', async () => {
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: true });
    Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, writable: true, value: null });
    const exit = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'exitPictureInPicture', { configurable: true, value: exit });
    const { video } = setup(0);
    const request = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, 'requestPictureInPicture', { configurable: true, value: request });

    const botao = screen.getByRole('button', { name: /Picture-in-Picture/ });
    await act(async () => {
      fireEvent.click(botao);
    });
    expect(request).toHaveBeenCalledTimes(1);

    (document as unknown as { pictureInPictureElement: unknown }).pictureInPictureElement = video;
    await act(async () => {
      fireEvent.click(botao);
    });
    expect(exit).toHaveBeenCalledTimes(1);

    (document as unknown as { pictureInPictureElement: unknown }).pictureInPictureElement = null;
    request.mockRejectedValueOnce(new Error('negado'));
    await act(async () => {
      fireEvent.click(botao);
    });
    expect(request).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, 'exitPictureInPicture');
  });
});

describe('VideoPlayer: pílula de retomada', () => {
  it('aparece com retomada, mostra o ponto e "Do início" volta a zero', () => {
    const { video } = setup(760);
    const pilula = screen.getByRole('status');
    expect(pilula).toHaveTextContent('Retomando de 12:37');
    fireEvent.click(screen.getByRole('button', { name: 'Do início' }));
    expect(video.currentTime).toBe(0);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('não aparece sem retomada', () => {
    setup(0);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('some sozinha após alguns segundos', () => {
    vi.useFakeTimers();
    setup(100);
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('some ao dar play', () => {
    const { video } = setup(100);
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.play(video);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('o botão de fechar remove a pílula', () => {
    setup(100);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('VideoPlayer: autoplay (?play=1)', () => {
  it('chama play() depois de carregar e retoma do ponto salvo', () => {
    const { video } = setup(100, true);
    const play = vi.fn().mockResolvedValue(undefined);
    video.play = play;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(97);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('não chama play() sem autoPlay', () => {
    const { video } = setup(100);
    const play = vi.fn().mockResolvedValue(undefined);
    video.play = play;
    fireEvent.loadedMetadata(video);
    expect(play).not.toHaveBeenCalled();
  });

  it('rejeição de play() é silenciosa (o Vitest falha a execução se sobrar rejeição não tratada)', async () => {
    const { video } = setup(0, true);
    video.play = vi.fn().mockRejectedValue(new DOMException('bloqueado', 'NotAllowedError'));
    expect(() => fireEvent.loadedMetadata(video)).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(video).toHaveAttribute('controls');
  });

  it('play() que lança de forma síncrona também não quebra', () => {
    const { video } = setup(0, true);
    video.play = vi.fn(() => {
      throw new Error('não implementado');
    });
    expect(() => fireEvent.loadedMetadata(video)).not.toThrow();
  });
});

