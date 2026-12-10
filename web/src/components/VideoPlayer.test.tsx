// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef, type ReactNode } from 'react';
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
  render(<VideoPlayer lessonId={1} src="/media/1" startAt={startAt} autoPlay={autoPlay} onProgress={onProgress} />);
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
    expect(onProgress).toHaveBeenCalledWith(97, 600, 1, expect.any(Number));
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


describe('VideoPlayer: troca de aula mantendo o <video>', () => {
  type Opts = { lessonId: number; startAt?: number; autoPlay?: boolean; endCard?: (c: { replay: () => void }) => ReactNode };
  const el = (o: Opts, onProgress: () => void) => (
    <VideoPlayer lessonId={o.lessonId} src={`/media/${o.lessonId}`} startAt={o.startAt ?? 0} autoPlay={o.autoPlay} endCard={o.endCard} onProgress={onProgress} />
  );
  function mount(first: Opts = { lessonId: 1 }) {
    const onProgress = vi.fn();
    const view = render(el(first, onProgress));
    const video = document.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(video, 'currentTime', { writable: true, value: 0 });
    Object.defineProperty(video, 'duration', { writable: true, value: 600 });
    Object.defineProperty(video, 'playbackRate', { writable: true, value: 1 });
    return { video, onProgress, view, go: (o: Opts) => view.rerender(el(o, onProgress)) };
  }

  it('o elemento <video> é o mesmo nó DOM e só troca o src', () => {
    const { video, go } = mount();
    go({ lessonId: 2, startAt: 100 });
    expect(document.querySelector('video')).toBe(video);
    expect(video).toHaveAttribute('src', '/media/2');
  });

  it('antes de trocar, envia o progresso da aula anterior com os valores e o id dela', () => {
    const { video, onProgress, go } = mount();
    video.currentTime = 50;
    fireEvent.timeUpdate(video);
    video.currentTime = 0; // o navegador zera o ponto ao trocar o src
    go({ lessonId: 2, startAt: 100 });
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(50, 600, 1, expect.any(Number));
  });

  it('não repete o envio quando a aula anterior já foi salva (pausa, fim)', () => {
    const { video, onProgress, go } = mount();
    video.currentTime = 600;
    fireEvent.ended(video);
    expect(onProgress).toHaveBeenCalledTimes(1);
    go({ lessonId: 2 });
    expect(onProgress).toHaveBeenCalledTimes(1);
  });

  it('não envia progresso da aula nova antes do loadedmetadata (evita gravar 0)', () => {
    const { video, onProgress, go } = mount();
    video.currentTime = 50;
    fireEvent.pause(video);
    onProgress.mockClear();
    go({ lessonId: 2, startAt: 100 });
    video.currentTime = 0;
    fireEvent.timeUpdate(video);
    fireEvent.pause(video);
    fireEvent.ended(video);
    expect(onProgress).not.toHaveBeenCalled();
    fireEvent.loadedMetadata(video);
    fireEvent.pause(video);
    expect(onProgress).toHaveBeenCalledWith(97, 600, 2, expect.any(Number));
  });

  it('retoma a aula nova 3 s antes do ponto salvo; sem ponto salvo não mexe', () => {
    const { video, go } = mount();
    go({ lessonId: 2, startAt: 100 });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(97);
    go({ lessonId: 3, startAt: 0 });
    video.currentTime = 4;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(4);
  });

  it('reaplica velocidade, volume e mudo salvos na aula nova', () => {
    localStorage.setItem('estudos.velocidade', '1.5');
    localStorage.setItem('estudos.volume', '0.4');
    localStorage.setItem('estudos.mudo', 'true');
    const { video, go } = mount();
    go({ lessonId: 2 });
    video.playbackRate = 1; // o navegador volta a 1x ao trocar o src
    video.volume = 1;
    video.muted = false;
    fireEvent.loadedMetadata(video);
    expect(video.playbackRate).toBe(1.5);
    expect(video.volume).toBeCloseTo(0.4);
    expect(video.muted).toBe(true);
    expect((screen.getByLabelText(/Velocidade/) as HTMLSelectElement).value).toBe('1.5');
  });

  it('a pílula de retomada reinicia para a aula nova', () => {
    const { go } = mount({ lessonId: 1, startAt: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    go({ lessonId: 2, startAt: 760 });
    expect(screen.getByRole('status')).toHaveTextContent('Retomando de 12:37');
    go({ lessonId: 3, startAt: 0 });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('aplica o autoPlay da aula nova', () => {
    const { video, go } = mount();
    const play = vi.fn().mockResolvedValue(undefined);
    video.play = play;
    go({ lessonId: 2, autoPlay: true });
    fireEvent.loadedMetadata(video);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('o cartão de fim aparece ao terminar, some ao dar play e é reiniciado na aula nova', () => {
    const cards: number[] = [];
    const endCard = ({ replay }: { replay: () => void }) => {
      cards.push(1);
      return <button onClick={replay}>cartão</button>;
    };
    const { video, go } = mount({ lessonId: 1, endCard });
    expect(screen.queryByText('cartão')).toBeNull();
    fireEvent.ended(video);
    expect(screen.getByText('cartão')).toBeInTheDocument();
    fireEvent.play(video);
    expect(screen.queryByText('cartão')).toBeNull();
    fireEvent.ended(video);
    expect(screen.getByText('cartão')).toBeInTheDocument();
    go({ lessonId: 2, endCard });
    expect(screen.queryByText('cartão')).toBeNull();
  });

  it('o cartão de fim também some ao buscar (seeking)', () => {
    const endCard = () => <p>cartão</p>;
    const { video } = mount({ lessonId: 1, endCard });
    fireEvent.ended(video);
    fireEvent.seeking(video);
    expect(screen.queryByText('cartão')).toBeNull();
  });

  it('"replay" volta ao início e toca', () => {
    const endCard = ({ replay }: { replay: () => void }) => <button onClick={replay}>de novo</button>;
    const { video } = mount({ lessonId: 1, endCard });
    const play = vi.fn().mockResolvedValue(undefined);
    video.play = play;
    video.currentTime = 600;
    fireEvent.ended(video);
    fireEvent.click(screen.getByText('de novo'));
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('de novo')).toBeNull();
  });

  it('ao desmontar, envia o progresso com o id da aula carregada', () => {
    const { video, onProgress, view, go } = mount();
    go({ lessonId: 2, startAt: 100 });
    fireEvent.loadedMetadata(video);
    video.currentTime = 200;
    view.unmount();
    expect(onProgress).toHaveBeenLastCalledWith(200, 600, 2, expect.any(Number));
  });
});

describe('VideoPlayer: erro de reprodução', () => {
  it('mostra mensagem acessível com "Tentar de novo" e link para baixar', () => {
    const { video } = setup(0);
    fireEvent.error(video);
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(/Não foi possível reproduzir/);
    const link = screen.getByRole('link', { name: /Baixar a aula/ });
    expect(link).toHaveAttribute('href', '/media/1');
    expect(link).toHaveAttribute('download');
  });

  it('"Tentar de novo" recarrega a fonte, some o erro e volta ao ponto onde estava', () => {
    const { video } = setup(0);
    const load = vi.fn();
    video.load = load;
    video.play = vi.fn().mockResolvedValue(undefined);
    video.currentTime = 120;
    fireEvent.error(video);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    video.currentTime = 0; // o navegador zera ao recarregar
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(120);
    expect(video.play).toHaveBeenCalledTimes(1);
  });

  it('o erro some quando o vídeo volta a carregar dados e na troca de aula', () => {
    const onProgress = vi.fn();
    const { rerender } = render(<VideoPlayer lessonId={1} src="/media/1" startAt={0} onProgress={onProgress} />);
    const video = document.querySelector('video') as HTMLVideoElement;
    fireEvent.error(video);
    fireEvent.loadedData(video);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.error(video);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(<VideoPlayer lessonId={2} src="/media/2" startAt={0} onProgress={onProgress} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignora o aborto pelo usuário (MEDIA_ERR_ABORTED)', () => {
    const { video } = setup(0);
    Object.defineProperty(video, 'error', { configurable: true, value: { code: 1 } });
    fireEvent.error(video);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('VideoPlayer: demora para começar', () => {
  const aviso = /Pode demorar a começar/;

  it('após waiting por mais de 8 s mostra o aviso, que some ao tocar', () => {
    vi.useFakeTimers();
    const { video } = setup(0);
    fireEvent.waiting(video);
    act(() => {
      vi.advanceTimersByTime(7900);
    });
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByText(aviso)).toBeInTheDocument();
    expect(screen.getByText(aviso).closest('[role="status"]')).not.toBeNull();
    fireEvent.playing(video);
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
  });

  it('pedir play e não começar em 8 s mostra o aviso; começar antes cancela', () => {
    vi.useFakeTimers();
    const { video } = setup(0);
    fireEvent.play(video);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    fireEvent.playing(video);
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    fireEvent.play(video);
    act(() => {
      vi.advanceTimersByTime(8100);
    });
    expect(screen.getByText(aviso)).toBeInTheDocument();
  });

  it('stalled só conta depois de pedir play; pausar cancela', () => {
    vi.useFakeTimers();
    const { video } = setup(0);
    fireEvent.stalled(video);
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    fireEvent.play(video);
    fireEvent.pause(video);
    fireEvent.stalled(video);
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
  });

  it('um erro substitui o aviso', () => {
    vi.useFakeTimers();
    const { video } = setup(0);
    fireEvent.waiting(video);
    act(() => {
      vi.advanceTimersByTime(8100);
    });
    fireEvent.error(video);
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
  });

  describe('rótulo central de velocidade', () => {
    const regiao = () => document.querySelector('.rate-label') as HTMLElement;

    it('a região viva educada existe vazia desde o início', () => {
      setup(0);
      expect(regiao()).toHaveAttribute('aria-live', 'polite');
      expect(regiao()).toBeEmptyDOMElement();
    });

    it('mostra "1,5x" ao trocar pelo seletor e some depois de 1 s', () => {
      vi.useFakeTimers();
      setup(0);
      fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '1.5' } });
      expect(regiao()).toHaveTextContent('1,5x');
      act(() => {
        vi.advanceTimersByTime(999);
      });
      expect(regiao()).toHaveTextContent('1,5x');
      act(() => {
        vi.advanceTimersByTime(2);
      });
      expect(regiao()).toBeEmptyDOMElement();
    });

    it('mostra ao mudar pelo evento ratechange (atalho ou menu nativo) e reinicia o tempo', () => {
      vi.useFakeTimers();
      const { video } = setup(0);
      (video as { playbackRate: number }).playbackRate = 1.25;
      fireEvent.rateChange(video);
      expect(regiao()).toHaveTextContent('1,25x');
      act(() => {
        vi.advanceTimersByTime(800);
      });
      (video as { playbackRate: number }).playbackRate = 1.5;
      fireEvent.rateChange(video);
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(regiao()).toHaveTextContent('1,5x');
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(regiao()).toBeEmptyDOMElement();
    });

    it('não aparece ao reaplicar a velocidade salva (loadedmetadata)', () => {
      localStorage.setItem('estudos.velocidade', '1.5');
      const { video } = setup(0);
      (video as { playbackRate: number }).playbackRate = 1;
      fireEvent.loadedMetadata(video);
      fireEvent.rateChange(video);
      expect(regiao()).toBeEmptyDOMElement();
    });

    it('não repete o rótulo quando o evento traz a mesma velocidade', () => {
      vi.useFakeTimers();
      const { video } = setup(0);
      fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '2' } });
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      fireEvent.rateChange(video);
      expect(regiao()).toBeEmptyDOMElement();
    });

    it('desmontar limpa o temporizador', () => {
      vi.useFakeTimers();
      setup(0);
      const base = vi.getTimerCount();
      fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '2' } });
      expect(vi.getTimerCount()).toBe(base + 1);
      cleanup();
      expect(vi.getTimerCount()).toBeLessThanOrEqual(base);
    });
  });

  it('expõe o <video> pelo videoRef (usado pelos atalhos e pela Media Session)', () => {
    const videoRef = createRef<HTMLVideoElement>();
    render(<VideoPlayer lessonId={1} src="/media/1" startAt={0} onProgress={vi.fn()} videoRef={videoRef} />);
    expect(videoRef.current).toBe(document.querySelector('video'));
  });
});
