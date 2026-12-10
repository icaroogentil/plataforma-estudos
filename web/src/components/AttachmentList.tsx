import { useEffect, useId, useState, type ReactNode } from 'react';
import type { TreeAttachmentDto } from '../../../shared/dto';
import { installExclusiveMedia } from '../exclusiveMedia';
import { formatSize } from '../format';
import { Highlight } from './Highlight';
import { Icon, type IconName } from './Icon';

type Subtype = 'pdf' | 'audio' | 'deck' | 'arquivo';

const LIMITE_RECOLHER = 3;

function subtype(a: TreeAttachmentDto): Subtype {
  if (a.kind === 'pdf' || a.kind === 'audio') return a.kind;
  return /\.apkg$/i.test(a.name) ? 'deck' : 'arquivo';
}

const ROTULO: Record<Subtype, string> = { pdf: 'PDF', audio: 'Áudio', deck: 'Deck do Anki', arquivo: 'Arquivo' };
const ICONE: Record<Subtype, IconName> = { pdf: 'file-text', audio: 'music', deck: 'layers', arquivo: 'download' };

/** "2,4 MB" em pt-BR, com espaço inseparável antes da unidade. */
function tamanho(bytes: number): string {
  return formatSize(bytes).replace('.', ',').replace(' ', ' ');
}

function startsCollapsed(count: number): boolean {
  if (count <= LIMITE_RECOLHER) return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches;
}

interface Props {
  attachments: TreeAttachmentDto[];
  title: string;
  /** Permite recolher a lista; começa recolhida no celular quando tem mais de 3 itens. */
  collapsible?: boolean;
  /** Termo da busca: destaca com <mark> o trecho casado no nome do anexo. */
  highlight?: string;
}

function Row({ a, highlight }: { a: TreeAttachmentDto; highlight?: string }) {
  const [playing, setPlaying] = useState(false);
  const sub = subtype(a);
  const href = `/files/${a.id}`;

  let action: ReactNode;
  if (sub === 'pdf') {
    action = (
      <a className="att-action" href={href} target="_blank" rel="noopener noreferrer">
        Abrir <Icon name="external" size={16} />
        <span className="visually-hidden"> {a.name} (abre em nova aba)</span>
      </a>
    );
  } else if (sub === 'audio') {
    // O botão permanece (o foco não vai para o <body>): alterna entre Ouvir e Fechar.
    action = (
      <button type="button" className="att-action" onClick={() => setPlaying((p) => !p)}>
        <Icon name={playing ? 'x' : 'play'} size={16} /> {playing ? 'Fechar' : 'Ouvir'}
        <span className="visually-hidden"> {a.name}</span>
      </button>
    );
  } else {
    action = (
      <a className="att-action" href={href} download>
        Baixar <Icon name="download" size={16} />
        <span className="visually-hidden"> {a.name}</span>
      </a>
    );
  }

  return (
    <li className="att-row" data-kind={sub}>
      <span className="att-icon" aria-hidden="true">
        <Icon name={ICONE[sub]} size={20} />
      </span>
      <div className="att-main">
        <span className="att-name">
          <Highlight text={a.name} query={highlight} />
        </span>
        <span className="att-meta">
          {ROTULO[sub]} · {tamanho(a.size)}
        </span>
        {sub === 'deck' ? <span className="att-hint">Abre no Anki ou no AnkiDroid depois de baixar.</span> : null}
      </div>
      {action}
      {sub === 'audio' && playing ? (
        <audio className="att-audio" controls autoPlay preload="none" src={href} aria-label={a.name} />
      ) : null}
    </li>
  );
}

export function AttachmentList({ attachments, title, collapsible = false, highlight }: Props) {
  const bodyId = useId();
  const [open, setOpen] = useState(() => !(collapsible && startsCollapsed(attachments.length)));
  const hasAudio = attachments.some((a) => a.kind === 'audio');
  useEffect(() => (hasAudio ? installExclusiveMedia() : undefined), [hasAudio]);

  if (attachments.length === 0) return null;
  const canToggle = collapsible && attachments.length > LIMITE_RECOLHER;
  
  const label = `${title} (${attachments.length})`;

  return (
    <section className="attachments">
      <h3 className="att-title">
        {canToggle ? (
          <button type="button" className="att-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
            <span>{label}</span>
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={20} />
          </button>
        ) : (
          label
        )}
      </h3>
      {open ? (
        <ul id={bodyId} className="att-list">
          {attachments.map((a) => (
            <Row key={a.id} a={a} highlight={highlight} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
