import { useEffect, useMemo, useRef, useState } from 'react';
import { createProgressReporter } from '../progressReporter';

const RATES = [1, 1.25, 1.5, 1.75, 2];

interface Props {
  src: string;
  /** Ponto salvo, em segundos; 0 se não houver. */
  startAt: number;
  onProgress: (positionSec: number, durationSec: number) => void;
}

export function VideoPlayer({ src, startAt, onProgress }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const [rate, setRate] = useState(1);

  const reporter = useMemo(() => createProgressReporter((p, d) => latest.current(p, d), 10_000, () => Date.now()), []);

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

  return (
    <div className="player">
      <video
        ref={ref}
        src={src}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          if (startAt > 0) e.currentTarget.currentTime = Math.max(0, startAt - 3);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration) && v.duration > 0) reporter.tick(v.currentTime, v.duration);
        }}
        onPause={(e) => flushFromEvent(e.currentTarget)}
        onEnded={(e) => flushFromEvent(e.currentTarget)}
      />
      <label className="speed">
        Velocidade{' '}
        <select
          value={rate}
          onChange={(e) => {
            const next = Number(e.target.value);
            setRate(next);
            if (ref.current) ref.current.playbackRate = next;
          }}
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
