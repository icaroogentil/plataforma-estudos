import { useEffect, useRef, type RefObject } from 'react';

const SEEK_VOLTAR = 5;
const SEEK_AVANCAR = 10;
/** timeupdate dispara várias vezes por segundo: atualiza a posição com moderação. */
const POSICAO_MIN_MS = 1000;

const ARTWORK = [
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
];

const ACOES: MediaSessionAction[] = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'];

export interface MediaSessionOptions {
  /** Só registra quando há um <video> na tela. */
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  title: string | undefined;
  artist: string | undefined;
  album: string | undefined;
  /** Sem função, o botão "anterior"/"próxima" da tela de bloqueio fica indisponível. */
  onPrev?: () => void;
  onNext?: () => void;
}

function sessao(): MediaSession | null {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator && navigator.mediaSession ? navigator.mediaSession : null;
}

function definir(s: MediaSession, acao: MediaSessionAction, h: MediaSessionActionHandler | null) {
  try {
    s.setActionHandler(acao, h);
  } catch {
    // ação não suportada neste navegador
  }
}

/** Controles na tela de bloqueio e na central de mídia (Media Session API). Sem suporte, não faz nada. */
export function useMediaSession({ enabled, videoRef, title, artist, album, onPrev, onNext }: MediaSessionOptions): void {
  const prevRef = useRef(onPrev);
  const nextRef = useRef(onNext);
  prevRef.current = onPrev;
  nextRef.current = onNext;
  const temPrev = Boolean(onPrev);
  const temNext = Boolean(onNext);

  // Metadados.
  useEffect(() => {
    const s = sessao();
    if (!s || !enabled || !title || typeof MediaMetadata === 'undefined') return;
    try {
      s.metadata = new MediaMetadata({ title, artist: artist ?? '', album: album ?? '', artwork: ARTWORK });
    } catch {
      // metadados inválidos: segue sem
    }
    return () => {
      try {
        s.metadata = null;
      } catch {
        // ignora
      }
    };
  }, [enabled, title, artist, album]);

  // Ações de reprodução e posição.
  useEffect(() => {
    const s = sessao();
    if (!s || !enabled) return;
    const video = () => videoRef.current;
    const saltar = (delta: number) => {
      const v = video();
      if (!v) return;
      const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
      v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta));
    };
    const positivo = (n: unknown, padrao: number) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : padrao);

    definir(s, 'play', () => {
      const v = video();
      if (v) void Promise.resolve(v.play()).catch(() => undefined);
    });
    definir(s, 'pause', () => video()?.pause());
    definir(s, 'seekbackward', (d) => saltar(-positivo(d?.seekOffset, SEEK_VOLTAR)));
    definir(s, 'seekforward', (d) => saltar(positivo(d?.seekOffset, SEEK_AVANCAR)));
    definir(s, 'seekto', (d) => {
      const v = video();
      if (!v || typeof d?.seekTime !== 'number' || !Number.isFinite(d.seekTime)) return;
      const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
      v.currentTime = Math.min(max, Math.max(0, d.seekTime));
    });
    definir(s, 'previoustrack', temPrev ? () => prevRef.current?.() : null);
    definir(s, 'nexttrack', temNext ? () => nextRef.current?.() : null);

    const v = video();
    let ultimo = 0;
    const posicao = (limitar: boolean) => {
      if (!v) return;
      if (limitar) {
        const agora = Date.now();
        if (agora - ultimo < POSICAO_MIN_MS) return;
        ultimo = agora;
      }
      const { duration, currentTime, playbackRate } = v;
      if (!Number.isFinite(duration) || duration <= 0) return;
      try {
        s.setPositionState({
          duration,
          playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
          position: Math.min(duration, Math.max(0, Number.isFinite(currentTime) ? currentTime : 0)),
        });
      } catch {
        // valores recusados pelo navegador
      }
    };
    const aoTempo = () => posicao(true);
    const aoMudar = () => posicao(false);
    const aoTocar = () => {
      s.playbackState = 'playing';
    };
    const aoPausar = () => {
      s.playbackState = 'paused';
    };
    v?.addEventListener('timeupdate', aoTempo);
    for (const ev of ['ratechange', 'seeked', 'loadedmetadata', 'durationchange']) v?.addEventListener(ev, aoMudar);
    v?.addEventListener('play', aoTocar);
    v?.addEventListener('pause', aoPausar);

    return () => {
      v?.removeEventListener('timeupdate', aoTempo);
      for (const ev of ['ratechange', 'seeked', 'loadedmetadata', 'durationchange']) v?.removeEventListener(ev, aoMudar);
      v?.removeEventListener('play', aoTocar);
      v?.removeEventListener('pause', aoPausar);
      for (const a of ACOES) definir(s, a, null);
      try {
        s.playbackState = 'none';
      } catch {
        // ignora
      }
    };
  }, [enabled, videoRef, temPrev, temNext]);
}
