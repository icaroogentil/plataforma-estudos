import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDuration } from '../format';
import { lerMudo, lerVelocidade, lerVolume, salvarMudo, salvarVelocidade, salvarVolume } from '../prefs';
import { createProgressReporter } from '../progressReporter';
import { Icon } from './Icon';
import { PlayerToolbar } from './PlayerToolbar';

const PILULA_MS = 6000;

interface Props {
  src: string;
  /** Ponto salvo, em segundos; 0 se não houver. */
  startAt: number;
  /** Tenta tocar ao carregar (?play=1). O navegador pode recusar; nesse caso fica parado. */
  autoPlay?: boolean;
  onProgress: (positionSec: number, durationSec: number) => void;
}

export function VideoPlayer({ src, startAt, autoPlay = false, onProgress }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const [rate, setRate] = useState(lerVelocidade);
  const [pilula, setPilula] = useState(startAt > 0);
  const resumeAt = Math.max(0, startAt - 3);

  const reporter = useMemo(() => createProgressReporter((p, d) => latest.current(p, d), 10_000, () => Date.now()), []);

  // Preferências de reprodução. O elemento é recriado a cada aula (key), então reaplica ao montar e em loadedmetadata.
  const aplicarPreferencias = (v: HTMLVideoElement) => {
    const velocidade = lerVelocidade();
    v.defaultPlaybackRate = velocidade;
    if (v.playbackRate !== velocidade) v.playbackRate = velocidade;
    setRate(velocidade);
    const volume = lerVolume();
    if (v.volume !== volume) v.volume = volume;
    const mudo = lerMudo();
    if (v.muted !== mudo) v.muted = mudo;
  };

  useEffect(() => {
    if (ref.current) aplicarPreferencias(ref.current);
  }, []);

  useEffect(() => {
    if (!pilula) return;
    const t = setTimeout(() => setPilula(false), PILULA_MS);
    return () => clearTimeout(t);
  }, [pilula]);

  useEffect(() => {
    const video = ref.current;
    const flush = () => {
      if (video && Number.isFinite(video.duration) && video.duration > 0) reporter.flush(video.currentTime, video.duration);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [reporter]);

  const flushFromEvent = (v: HTMLVideoElement) => {
    if (Number.isFinite(v.duration) && v.duration > 0) reporter.flush(v.currentTime, v.duration);
  };

  const mudarVelocidade = (next: number) => {
    setRate(next);
    salvarVelocidade(next);
    if (ref.current) ref.current.playbackRate = next;
  };

  const saltar = (delta: number) => {
    const v = ref.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
    v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta));
  };

  const doInicio = () => {
    if (ref.current) ref.current.currentTime = 0;
    setPilula(false);
  };

  const tentarTocar = (v: HTMLVideoElement) => {
    try {
      // O navegador pode recusar (autoplay sem gesto): cai no botão de play nativo, sem erro.
      void Promise.resolve(v.play()).catch(() => undefined);
    } catch {
      // play() indisponível
    }
  };

  return (
    <div className="player">
      <div className="player-stage">
        <video
          ref={ref}
          src={src}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            aplicarPreferencias(v);
            if (startAt > 0) v.currentTime = resumeAt;
            if (autoPlay) tentarTocar(v);
          }}
          onRateChange={(e) => {
            const r = e.currentTarget.playbackRate;
            if (!Number.isFinite(r) || r <= 0) return;
            setRate(r);
            salvarVelocidade(r);
          }}
          onVolumeChange={(e) => {
            salvarVolume(e.currentTarget.volume);
            salvarMudo(e.currentTarget.muted);
          }}
          onPlay={() => setPilula(false)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration) && v.duration > 0) reporter.tick(v.currentTime, v.duration);
          }}
          onPause={(e) => flushFromEvent(e.currentTarget)}
          onEnded={(e) => flushFromEvent(e.currentTarget)}
        />
        {pilula ? (
          <div className="resume-pill" role="status">
            <span>Retomando de {formatDuration(resumeAt)}</span>
            <button type="button" className="resume-pill-btn" onClick={doInicio}>
              Do início
            </button>
            <button
              type="button"
              className="resume-pill-close"
              aria-label="Fechar aviso"
              onClick={() => setPilula(false)}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        ) : null}
      </div>
      <PlayerToolbar videoRef={ref} rate={rate} onRateChange={mudarVelocidade} onSeek={saltar} />
    </div>
  );
}
