// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoPlayer } from './VideoPlayer';

function setup(startAt: number) {
  const onProgress = vi.fn();
  render(<VideoPlayer src="/media/1" startAt={startAt} onProgress={onProgress} />);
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
