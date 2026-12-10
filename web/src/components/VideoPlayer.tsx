import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatDuration } from '../format';
import { lerMudo, lerVelocidade, lerVolume, salvarMudo, salvarVelocidade, salvarVolume } from '../prefs';
import { createProgressReporter } from '../progressReporter';
import { Icon } from './Icon';
import { PlayerToolbar } from './PlayerToolbar';

const PILULA_MS = 6000;

interface Props {
  /** Identifica a aula carregada; ao mudar, o mesmo <video> troca de fonte (mantém a tela cheia). */
  lessonId: number;
  src: string;
  /** Ponto salvo, em segundos; 0 se não houver. */
  startAt: number;
  /** Tenta tocar ao carregar (?play=1). O navegador pode recusar; nesse caso fica parado. */
  autoPlay?: boolean;
  /** O terceiro argumento é a aula a que o progresso pertence (pode ser a anterior, no envio ao trocar de aula). */
  onProgress: (positionSec: number, durationSec: number, lessonId: number) => void;
  /** Cartão exibido sobre o vídeo quando ele termina. `replay` volta ao início e toca. */
  endCard?: (ctx: { replay: () => void }) => ReactNode;
}

interface Snapshot {
  lessonId: number;
  pos: number;
  dur: number;
  /** Última posição já enviada para esta aula. */
  sent: number | null;
}

export function VideoPlayer({ lessonId, src, startAt, autoPlay = false, onProgress, endCard }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const [rate, setRate] = useState(lerVelocidade);
  const [pilula, setPilula] = useState(startAt > 0);
  const [terminou, setTerminou] = useState(false);
  const resumeAt = Math.max(0, startAt - 3);
  // Aula cujos metadados já carregaram (dona dos eventos atuais) e se a fonte atual já está pronta para reportar progresso.
  const loaded = useRef<number | null>(lessonId);
  const ready = useRef(true);
  const snap = useRef<Snapshot>({ lessonId, pos: 0, dur: 0, sent: null });

  const reporter = useMemo(
    () =>
      createProgressReporter(
        (p, d) => {
          if (snap.current.lessonId === loaded.current) snap.current.sent = p;
          latest.current(p, d, loaded.current ?? lessonId);
        },
        10_000,
        () => Date.now(),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Preferências de reprodução: reaplica ao montar, ao trocar de aula e em loadedmetadata (o navegador pode zerar ao trocar o src).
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

  // Troca de aula (mesmo <video>): envia o que faltou da anterior com os valores dela e zera o estado da nova.
  // O navegador zera o ponto ao trocar o src, por isso usa o último ponto visto (snapshot), não o do elemento.
  const anterior = useRef(lessonId);
  useLayoutEffect(() => {
    if (anterior.current === lessonId) return;
    anterior.current = lessonId;
    const s = snap.current;
    if (s.lessonId === loaded.current && s.dur > 0 && s.sent !== s.pos) {
      latest.current(s.pos, s.dur, s.lessonId);
      s.sent = s.pos;
    }
    ready.current = false;
    setTerminou(false);
    setPilula(startAt > 0);
    if (ref.current) aplicarPreferencias(ref.current);
    // startAt acompanha o lessonId (mesma renderização)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  useEffect(() => {
    if (ref.current) aplicarPreferencias(ref.current);
  }, []);

  useEffect(() => {
    if (!pilula) return;
    const t = setTimeout(() => setPilula(false), PILULA_MS);
    return () => clearTimeout(t);
  }, [pilula, lessonId]);

  const registrar = (v: HTMLVideoElement): boolean => {
    if (!ready.current || !Number.isFinite(v.duration) || v.duration <= 0) return false;
    snap.current = { lessonId: loaded.current ?? lessonId, pos: v.currentTime, dur: v.duration, sent: snap.current.lessonId === loaded.current ? snap.current.sent : null };
    return true;
  };

  useEffect(() => {
    const video = ref.current;
    const flush = () => {
      if (video && registrar(video)) reporter.flush(video.currentTime, video.duration);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reporter]);

  const flushFromEvent = (v: HTMLVideoElement) => {
    if (registrar(v)) reporter.flush(v.currentTime, v.duration);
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

  const recomecar = () => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    setTerminou(false);
    tentarTocar(v);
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
            loaded.current = lessonId;
            ready.current = true;
            snap.current = { lessonId, pos: 0, dur: 0, sent: null };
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
          onPlay={() => {
            setPilula(false);
            setTerminou(false);
          }}
          onSeeking={() => setTerminou(false)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (registrar(v)) reporter.tick(v.currentTime, v.duration);
          }}
          onPause={(e) => flushFromEvent(e.currentTarget)}
          onEnded={(e) => {
            flushFromEvent(e.currentTarget);
            setTerminou(true);
          }}
        />
        {terminou && endCard ? <Fragment key={lessonId}>{endCard({ replay: recomecar })}</Fragment> : null}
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
