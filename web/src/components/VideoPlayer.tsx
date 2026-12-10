import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { formatDuration } from '../format';
import { lerMudo, lerVelocidade, lerVolume, salvarMudo, salvarVelocidade, salvarVolume } from '../prefs';
import '../styles/feedback.css';
import '../styles/shortcuts.css';
import { createProgressReporter } from '../progressReporter';
import { Banner } from './Banner';
import { Button } from './Button';
import { Icon } from './Icon';
import { PlayerToolbar, formatarVelocidade } from './PlayerToolbar';

const PILULA_MS = 6000;
/** Sem começar a tocar depois deste tempo, avisa que pode demorar. */
const DEMORA_MS = 8000;
/** Tempo do rótulo central de velocidade sobre o vídeo. */
const ROTULO_MS = 1000;

interface Props {
  /** Identifica a aula carregada; ao mudar, o mesmo <video> troca de fonte (mantém a tela cheia). */
  lessonId: number;
  src: string;
  /** Ponto salvo, em segundos; 0 se não houver. */
  startAt: number;
  /** Tenta tocar ao carregar (?play=1). O navegador pode recusar; nesse caso fica parado. */
  autoPlay?: boolean;
  /**
   * O terceiro argumento é a aula a que o progresso pertence (pode ser a anterior, no envio ao trocar de aula);
   * o quarto, o momento (ms) em que a posição foi observada.
   */
  onProgress: (positionSec: number, durationSec: number, lessonId: number, observedAt: number) => void;
  /** Cartão exibido sobre o vídeo quando ele termina. `replay` volta ao início e toca. */
  endCard?: (ctx: { replay: () => void }) => ReactNode;
  /** Dá acesso ao <video> a quem está fora (atalhos de teclado, Media Session). */
  videoRef?: RefObject<HTMLVideoElement | null>;
  /** Botão "Modo teatro" na barra do player (só aparece no desktop, pelo CSS). */
  teatro?: { ativo: boolean; onToggle: () => void };
}

interface Snapshot {
  lessonId: number;
  pos: number;
  dur: number;
  /** Última posição já enviada para esta aula. */
  sent: number | null;
  /** Quando a posição foi observada (ms). */
  at: number;
}

/** Margem abaixo do ponto de retomada: antes de o seek "pegar", posições menores não são gravadas. */
const MARGEM_RETOMADA = 5;

export function VideoPlayer({ lessonId, src, startAt, autoPlay = false, onProgress, endCard, videoRef, teatro }: Props) {
  const propria = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? propria;
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const [rate, setRate] = useState(lerVelocidade);
  // Última velocidade conhecida: só uma mudança real mostra o rótulo central (não a reaplicação da preferência).
  const rateRef = useRef(rate);
  const [rotulo, setRotulo] = useState('');
  const timerRotulo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pilula, setPilula] = useState(startAt > 0);
  const [terminou, setTerminou] = useState(false);
  const [erro, setErro] = useState(false);
  const [demora, setDemora] = useState(false);
  // Aguardando o vídeo começar a tocar (play pedido ou waiting): arma o aviso de demora.
  const timerDemora = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tocarPedido = useRef(false);
  // Posição e intenção de tocar a restaurar depois de "Tentar de novo" (o load() zera o ponto).
  const retomarApos = useRef<{ pos: number } | null>(null);
  const resumeAt = Math.max(0, startAt - 3);
  // Aula cujos metadados já carregaram (dona dos eventos atuais) e se a fonte atual já está pronta para reportar progresso.
  const loaded = useRef<number | null>(lessonId);
  const ready = useRef(true);
  const snap = useRef<Snapshot>({ lessonId, pos: 0, dur: 0, sent: null, at: 0 });
  // Retomada: o seek pode ser recusado (Safari do iPhone, fonte lenta). Enquanto não "pegar", nada abaixo de
  // `guarda` é gravado (evita gravar ~0 s por cima do ponto salvo). `interagiu`: o usuário já tocou/buscou nesta aula,
  // então um ponto novo vindo do servidor não move mais a reprodução. `seekAlvo`: destino do nosso último seek.
  const guarda = useRef<number | null>(null);
  const interagiu = useRef(false);
  const seekAlvo = useRef<number | null>(null);
  const alvoRetomada = useRef<number | null>(null);
  const playProprio = useRef(false);

  const reporter = useMemo(
    () =>
      createProgressReporter(
        (p, d, at) => {
          if (snap.current.lessonId === loaded.current) snap.current.sent = p;
          latest.current(p, d, loaded.current ?? lessonId, at);
        },
        10_000,
        () => Date.now(),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const armarDemora = () => {
    if (timerDemora.current !== undefined) return;
    timerDemora.current = setTimeout(() => {
      timerDemora.current = undefined;
      setDemora(true);
    }, DEMORA_MS);
  };
  const desarmarDemora = () => {
    if (timerDemora.current !== undefined) clearTimeout(timerDemora.current);
    timerDemora.current = undefined;
    setDemora(false);
  };
  useEffect(() => () => {
    if (timerDemora.current !== undefined) clearTimeout(timerDemora.current);
    if (timerRotulo.current !== undefined) clearTimeout(timerRotulo.current);
  }, []);

  const mostrarRotulo = (r: number) => {
    if (r === rateRef.current) return;
    rateRef.current = r;
    setRotulo(formatarVelocidade(r));
    if (timerRotulo.current !== undefined) clearTimeout(timerRotulo.current);
    timerRotulo.current = setTimeout(() => {
      timerRotulo.current = undefined;
      setRotulo('');
    }, ROTULO_MS);
  };

  // Preferências de reprodução: reaplica ao montar, ao trocar de aula e em loadedmetadata (o navegador pode zerar ao trocar o src).
  const aplicarPreferencias = (v: HTMLVideoElement) => {
    const velocidade = lerVelocidade();
    v.defaultPlaybackRate = velocidade;
    rateRef.current = velocidade;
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
      latest.current(s.pos, s.dur, s.lessonId, s.at);
      s.sent = s.pos;
    }
    ready.current = false;
    guarda.current = null;
    interagiu.current = false;
    seekAlvo.current = null;
    setTerminou(false);
    setErro(false);
    tocarPedido.current = false;
    retomarApos.current = null;
    desarmarDemora();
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
    if (guarda.current !== null) {
      if (v.currentTime < guarda.current) return false; // o seek de retomada ainda não pegou
      guarda.current = null;
    }
    snap.current = {
      lessonId: loaded.current ?? lessonId,
      pos: v.currentTime,
      dur: v.duration,
      sent: snap.current.lessonId === loaded.current ? snap.current.sent : null,
      at: Date.now(),
    };
    return true;
  };

  /** Leva ao ponto de retomada e arma a guarda até o seek pegar. */
  const buscarRetomada = (v: HTMLVideoElement, alvo: number) => {
    seekAlvo.current = alvo;
    alvoRetomada.current = alvo;
    const limite = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(alvo, v.duration) : alvo;
    guarda.current = limite - MARGEM_RETOMADA > 0 ? limite - MARGEM_RETOMADA : null;
    v.currentTime = alvo;
  };
  /** Reaplica o seek se ele ainda não pegou (loadeddata/canplay/play). */
  const reaplicarRetomada = (v: HTMLVideoElement) => {
    const alvo = alvoRetomada.current;
    if (guarda.current === null || alvo === null || v.currentTime >= guarda.current) return;
    seekAlvo.current = alvo;
    v.currentTime = alvo;
  };
  /** O usuário assumiu o controle: a posição dele vale, sem guarda nem novos seeks automáticos. */
  const marcarInteracao = () => {
    interagiu.current = true;
    guarda.current = null;
  };

  // Ponto de retomada que muda depois do loadedmetadata (aula em cache com ponto velho, pendente reenviado,
  // outro aparelho): refaz o seek se o usuário ainda não interagiu e nada desta aula foi gravado.
  const retomadaAplicada = useRef({ lessonId, startAt });
  useEffect(() => {
    const antes = retomadaAplicada.current;
    retomadaAplicada.current = { lessonId, startAt };
    if (antes.lessonId !== lessonId || antes.startAt === startAt) return;
    const v = ref.current;
    if (!v || loaded.current !== lessonId || !ready.current || interagiu.current) return;
    if (snap.current.lessonId === lessonId && snap.current.sent !== null) return;
    if (Math.abs(v.currentTime - resumeAt) < 1) return;
    if (startAt > 0) {
      buscarRetomada(v, resumeAt);
      setPilula(true);
    } else {
      guarda.current = null;
      seekAlvo.current = 0;
      v.currentTime = 0;
      setPilula(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, startAt]);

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
    mostrarRotulo(next);
    if (ref.current) ref.current.playbackRate = next;
  };

  const saltar = (delta: number) => {
    const v = ref.current;
    if (!v) return;
    marcarInteracao();
    const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
    v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta));
  };

  const doInicio = () => {
    marcarInteracao();
    if (ref.current) ref.current.currentTime = 0;
    setPilula(false);
  };

  const recomecar = () => {
    const v = ref.current;
    if (!v) return;
    marcarInteracao();
    v.currentTime = 0;
    setTerminou(false);
    tentarTocar(v);
  };

  const tentarDeNovo = () => {
    const v = ref.current;
    if (!v) return;
    retomarApos.current = { pos: Number.isFinite(v.currentTime) ? v.currentTime : 0 };
    setErro(false);
    desarmarDemora();
    try {
      v.load();
    } catch {
      // load() indisponível
    }
  };

  const tentarTocar = (v: HTMLVideoElement) => {
    try {
      // O navegador pode recusar (autoplay sem gesto): cai no botão de play nativo, sem erro.
      playProprio.current = true;
      void Promise.resolve(v.play()).catch(() => {
        playProprio.current = false;
      });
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
            snap.current = { lessonId, pos: 0, dur: 0, sent: null, at: 0 };
            retomadaAplicada.current = { lessonId, startAt };
            const retomar = retomarApos.current;
            retomarApos.current = null;
            if (retomar) {
              v.currentTime = retomar.pos;
              tentarTocar(v);
              return;
            }
            guarda.current = null;
            seekAlvo.current = null;
            if (startAt > 0) buscarRetomada(v, resumeAt);
            if (autoPlay) tentarTocar(v);
          }}
          onRateChange={(e) => {
            const r = e.currentTarget.playbackRate;
            if (!Number.isFinite(r) || r <= 0) return;
            setRate(r);
            salvarVelocidade(r);
            mostrarRotulo(r);
          }}
          onVolumeChange={(e) => {
            salvarVolume(e.currentTarget.volume);
            salvarMudo(e.currentTarget.muted);
          }}
          onPlay={(e) => {
            reaplicarRetomada(e.currentTarget);
            if (playProprio.current) playProprio.current = false;
            else marcarInteracao();
            setPilula(false);
            setTerminou(false);
            tocarPedido.current = true;
            armarDemora();
          }}
          onPlaying={desarmarDemora}
          onWaiting={armarDemora}
          onStalled={() => {
            if (tocarPedido.current) armarDemora();
          }}
          onLoadedData={(e) => {
            reaplicarRetomada(e.currentTarget);
            setErro(false);
            desarmarDemora();
          }}
          onCanPlay={(e) => reaplicarRetomada(e.currentTarget)}
          onError={(e) => {
            // MEDIA_ERR_ABORTED (1) é o usuário/navegador cancelando, não uma falha.
            if (e.currentTarget.error?.code === 1) return;
            tocarPedido.current = false;
            desarmarDemora();
            setErro(true);
          }}
          onSeeking={(e) => {
            setTerminou(false);
            // Seek que não é o nosso (barra nativa, teclado, Media Session): o usuário assumiu.
            const alvo = seekAlvo.current;
            if (alvo === null || Math.abs(e.currentTarget.currentTime - alvo) > 0.5) marcarInteracao();
            else seekAlvo.current = null;
          }}
          onSeeked={(e) => {
            if (guarda.current !== null && e.currentTarget.currentTime >= guarda.current) guarda.current = null;
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (registrar(v)) reporter.tick(v.currentTime, v.duration);
          }}
          onPause={(e) => {
            tocarPedido.current = false;
            desarmarDemora();
            flushFromEvent(e.currentTarget);
          }}
          onEnded={(e) => {
            tocarPedido.current = false;
            desarmarDemora();
            flushFromEvent(e.currentTarget);
            setTerminou(true);
          }}
        />
        <div className="rate-label" aria-live="polite" aria-atomic="true">
          {rotulo ? <span className="rate-label-text">{rotulo}</span> : null}
        </div>
        {terminou && endCard ? <Fragment key={lessonId}>{endCard({ replay: recomecar })}</Fragment> : null}
        {demora && !erro ? (
          <div className="player-hint" role="status">
            Pode demorar a começar (índice no fim do arquivo)
          </div>
        ) : null}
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
      {erro ? (
        <Banner
          tone="danger"
          action={
            <span className="player-error-actions">
              <Button size="sm" variant="secondary" icon="refresh" onClick={tentarDeNovo}>
                Tentar de novo
              </Button>
              <a className="player-error-link" href={src} download>
                Baixar a aula
              </a>
            </span>
          }
        >
          Não foi possível reproduzir esta aula.
        </Banner>
      ) : null}
      <PlayerToolbar videoRef={ref} rate={rate} onRateChange={mudarVelocidade} onSeek={saltar} teatro={teatro} />
    </div>
  );
}
