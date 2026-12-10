import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AfterLesson } from '../courseTree';
import { formatDuration } from '../format';
import { lerAutoProxima, salvarAutoProxima } from '../prefs';
import { Button, buttonClassName } from './Button';

export const CONTAGEM_SEGUNDOS = 8;

const COMPACTO = '(max-width: 767px) and (orientation: portrait)';

/** Celular em retrato: o vídeo tem ~210 px de altura, então o cartão esconde o secundário atrás de "Mais". */
function useCompacto(): boolean {
  const consulta = () => (typeof window.matchMedia === 'function' ? window.matchMedia(COMPACTO) : null);
  const [compacto, setCompacto] = useState(() => consulta()?.matches ?? false);
  useEffect(() => {
    const mq = consulta();
    if (!mq) return;
    const atualizar = () => setCompacto(mq.matches);
    atualizar();
    mq.addEventListener?.('change', atualizar);
    return () => mq.removeEventListener?.('change', atualizar);
  }, []);
  return compacto;
}

interface Props {
  after: AfterLesson;
  courseId: number;
  courseName?: string;
  /** Reinicia o vídeo (currentTime = 0 e play). */
  onReplay: () => void;
}

/** Cartão sobre o vídeo quando ele termina: próxima aula com contagem cancelável, fim de módulo ou de curso. */
export function EndCard({ after, courseId, courseName, onReplay }: Props) {
  const navigate = useNavigate();
  const nextId = after.kind === 'next' ? after.nextId : null;
  const [auto, setAuto] = useState(lerAutoProxima);
  const [cancelado, setCancelado] = useState(false);
  const [restante, setRestante] = useState(CONTAGEM_SEGUNDOS);
  const [aviso, setAviso] = useState('');
  const raiz = useRef<HTMLDivElement>(null);
  const compacto = useCompacto();
  const [mais, setMais] = useState(false);
  const maisId = useId();
  const contando = nextId !== null && auto && !cancelado;

  const ir = () => {
    if (nextId !== null) navigate(`/aula/${nextId}?play=1`);
  };
  const irRefFn = useRef(ir);
  irRefFn.current = ir;

  useEffect(() => {
    if (!contando) return;
    if (restante <= 0) {
      irRefFn.current();
      return;
    }
    const t = setTimeout(() => setRestante((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [contando, restante]);

  useEffect(() => {
    if (!contando) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelar();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Região viva: começa vazia e recebe o texto depois de montada, para o leitor de tela anunciar; só muda no início e ao cancelar.
  useEffect(() => {
    if (after.kind === 'next' && auto && !cancelado) {
      setAviso(`Próxima aula em ${CONTAGEM_SEGUNDOS} segundos${after.title ? `: ${after.title}` : ''}`);
    }
    // só no início da contagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, cancelado]);

  function cancelar() {
    setCancelado(true);
    setAviso('Reprodução automática cancelada');
    // O botão Cancelar some: leva o foco ao primário para não perdê-lo.
    setTimeout(() => raiz.current?.querySelector<HTMLElement>('.endcard-go')?.focus(), 0);
  }

  const alternarAuto = (ligada: boolean) => {
    setAuto(ligada);
    salvarAutoProxima(ligada);
    setCancelado(false);
    setRestante(CONTAGEM_SEGUNDOS);
    if (!ligada) setAviso('');
  };

  const replay = () => {
    setCancelado(true);
    onReplay();
  };

  const interruptor = (
    <label className="endcard-switch">
      <input
        type="checkbox"
        role="switch"
        checked={auto}
        onChange={(e) => alternarAuto(e.target.checked)}
      />
      <span>Reproduzir a próxima automaticamente</span>
    </label>
  );

  const replayBtn = (
    <Button variant="ghost" icon="rotate-ccw" className="endcard-replay" onClick={replay}>
      Assistir de novo
    </Button>
  );

  /** Compacto: o secundário (replay e interruptor) vai atrás de "Mais"; senão, tudo à vista. */
  const maisBtn = compacto ? (
    <Button variant="ghost" className="endcard-more-btn" aria-expanded={mais} aria-controls={maisId} onClick={() => setMais((m) => !m)}>
      Mais
    </Button>
  ) : null;
  const extras = (comInterruptor: boolean) =>
    compacto ? (
      mais ? (
        <div className="endcard-more" id={maisId}>
          {replayBtn}
          {comInterruptor ? interruptor : null}
        </div>
      ) : null
    ) : (
      <>
        {comInterruptor ? interruptor : null}
      </>
    );

  if (after.kind === 'end') {
    const concluido = after.pending === 0;
    return (
      <div className="endcard" role="group" aria-label="Fim da aula">
        <div className="endcard-body">
          <p className="endcard-title">{concluido ? 'Você concluiu o curso' : 'Você chegou ao fim do curso'}</p>
          {after.pending ? (
            <p className="endcard-sub">
              {after.pending === 1 ? 'Falta 1 aula não concluída' : `Faltam ${after.pending} aulas não concluídas`}
            </p>
          ) : courseName ? (
            <p className="endcard-sub">{courseName}</p>
          ) : null}
          <div className="endcard-actions">
            <Link to={`/curso/${courseId}`} className={buttonClassName({ variant: 'primary' })}>
              Voltar ao curso
            </Link>
            <Link to="/" className={buttonClassName({ variant: 'secondary' })}>
              Biblioteca
            </Link>
            {compacto ? maisBtn : replayBtn}
          </div>
          {extras(false)}
        </div>
      </div>
    );
  }

  const eyebrow = after.nextModule ? `Próximo módulo · ${after.nextModule}` : 'A seguir';
  return (
    <div className="endcard" role="group" aria-label="Fim da aula" ref={raiz}>
      <div className="endcard-body">
        <p className="visually-hidden" role="status">
          {aviso}
        </p>
        {after.endedModule ? <p className="endcard-ended">Fim do módulo {after.endedModule}</p> : null}
        <p className="endcard-eyebrow">{eyebrow}</p>
        <p className="endcard-title">
          {after.title ?? 'Próxima aula'}
          {after.durationSec ? <span className="endcard-dur"> · {formatDuration(after.durationSec)}</span> : null}
        </p>
        {contando ? (
          <p className="endcard-count" aria-hidden="true">
            <span className="endcard-ring" key={String(auto)}>
              <svg viewBox="0 0 36 36" width="44" height="44" focusable="false">
                <circle className="endcard-ring-bg" cx="18" cy="18" r="16" />
                <circle className="endcard-ring-fg" cx="18" cy="18" r="16" pathLength="100" />
              </svg>
              <span className="endcard-num">{restante}</span>
            </span>
            <span>Próxima aula em {restante} s</span>
          </p>
        ) : null}
        <div className="endcard-actions">
          <Button variant="primary" className="endcard-go" onClick={ir}>
            {contando ? 'Ir agora' : cancelado && auto ? 'Ir agora' : 'Próxima aula'}
          </Button>
          {contando ? (
            <Button variant="secondary" onClick={cancelar}>
              Cancelar
            </Button>
          ) : null}
          {compacto ? maisBtn : replayBtn}
        </div>
        {extras(true)}
      </div>
    </div>
  );
}
