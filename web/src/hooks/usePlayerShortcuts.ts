import { useEffect, useRef, type RefObject } from 'react';

/** Velocidades oferecidas pelo player (mesma lista do seletor). */
const VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface PlayerShortcutsOptions {
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onTheater: () => void;
  onHelp: () => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleCompleted: () => void;
}

/** Foco num campo em que a tecla tem outro significado (digitar, escolher). */
function emCampo(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest('input, textarea, select')) return true;
  return el.isContentEditable || el.closest('[contenteditable]:not([contenteditable="false"])') !== null;
}

function tocarSeguro(v: HTMLVideoElement) {
  try {
    void Promise.resolve(v.play()).catch(() => undefined);
  } catch {
    // play() indisponível
  }
}

function seguro(fn: () => unknown) {
  try {
    void Promise.resolve(fn()).catch(() => undefined);
  } catch {
    // API indisponível ou recusada
  }
}

function saltar(v: HTMLVideoElement, delta: number) {
  const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
  v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta));
}

function mudarVelocidade(v: HTMLVideoElement, direcao: 1 | -1) {
  const atual = v.playbackRate;
  const alvo =
    direcao > 0
      ? VELOCIDADES.find((r) => r > atual + 1e-6)
      : [...VELOCIDADES].reverse().find((r) => r < atual - 1e-6);
  if (alvo !== undefined) v.playbackRate = alvo;
}

function alternarTelaCheia(v: HTMLVideoElement) {
  if (document.fullscreenElement) {
    if (typeof document.exitFullscreen === 'function') seguro(() => document.exitFullscreen());
    return;
  }
  if (typeof v.requestFullscreen === 'function') {
    seguro(() => v.requestFullscreen());
    return;
  }
  const ios = v as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
  if (typeof ios.webkitEnterFullscreen === 'function') seguro(() => ios.webkitEnterFullscreen?.());
}

function alternarPip(v: HTMLVideoElement) {
  if (document.pictureInPictureEnabled !== true) return;
  if (document.pictureInPictureElement === v) {
    if (typeof document.exitPictureInPicture === 'function') seguro(() => document.exitPictureInPicture());
  } else if (typeof v.requestPictureInPicture === 'function') {
    seguro(() => v.requestPictureInPicture());
  }
}

/**
 * Atalhos de teclado da aula (padrão do YouTube). Não dispara em campos de texto, com Ctrl/Meta/Alt,
 * com diálogo aberto nem sobre o cartão de fim. Só trata (e só então faz preventDefault) as teclas da lista.
 */
export function usePlayerShortcuts(options: PlayerShortcutsOptions): void {
  const ref = useRef(options);
  ref.current = options;
  const { enabled } = options;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (emCampo(alvo)) return;
      if (alvo?.closest('dialog') || document.querySelector('dialog[open]')) return;
      if (alvo?.closest('.endcard')) return;

      const { videoRef, onTheater, onHelp, onNext, onPrev, onToggleCompleted } = ref.current;
      const v = videoRef.current;
      const noVideo = alvo === v;
      const key = e.key;
      const letra = key.length === 1 ? key.toLowerCase() : key;
      const semShift = !e.shiftKey;
      let tratada = true;

      // Espaço e setas: o <video> focado já os trata; botões, links e grupos de opções também.
      const nativoEspaco = noVideo || alvo?.closest('button, a[href], summary, [role="button"], [role="switch"]') != null;
      const nativoSetas =
        noVideo || alvo?.closest('[role="radiogroup"], [role="menu"], [role="listbox"], [role="tablist"], [role="slider"]') != null;

      if (key === ' ' && semShift) {
        if (nativoEspaco) return;
        if (v) (v.paused ? tocarSeguro(v) : v.pause());
      } else if (letra === 'k' && semShift) {
        if (v) (v.paused ? tocarSeguro(v) : v.pause());
      } else if ((key === 'ArrowLeft' || key === 'ArrowRight') && semShift) {
        if (nativoSetas) return;
        if (v) saltar(v, key === 'ArrowLeft' ? -5 : 5);
      } else if ((letra === 'j' || letra === 'l') && semShift) {
        if (v) saltar(v, letra === 'j' ? -10 : 10);
      } else if (key === '>' || key === '<') {
        if (v) mudarVelocidade(v, key === '>' ? 1 : -1);
      } else if (/^[0-9]$/.test(key) && semShift) {
        if (v && Number.isFinite(v.duration) && v.duration > 0) v.currentTime = (v.duration * Number(key)) / 10;
      } else if (letra === 'm' && semShift) {
        if (!e.repeat && v) v.muted = !v.muted;
      } else if (letra === 'f' && semShift) {
        if (!e.repeat && v) alternarTelaCheia(v);
      } else if (letra === 'i' && semShift) {
        if (!e.repeat && v) alternarPip(v);
      } else if (letra === 't' && semShift) {
        if (!e.repeat) onTheater();
      } else if (key === '?') {
        if (!e.repeat) onHelp();
      } else if (e.shiftKey && letra === 'n') {
        if (!e.repeat) onNext();
      } else if (e.shiftKey && letra === 'p') {
        if (!e.repeat) onPrev();
      } else if (e.shiftKey && letra === 'c') {
        if (!e.repeat) onToggleCompleted();
      } else {
        tratada = false;
      }
      if (tratada) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}
