import { useCallback, useMemo, useState } from 'react';
import type { TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { groupStats } from '../courseTree';
import { formatDuration } from '../format';
import { AttachmentList } from './AttachmentList';
import { Icon } from './Icon';

/** Até este total de aulas, os módulos de primeiro nível começam abertos; acima, recolhidos. */
const LIMITE_ABERTO = 100;

function countAttachments(g: TreeGroupDto): number {
  return g.attachments.length + g.groups.reduce((n, s) => n + countAttachments(s), 0);
}

function allGroupIds(g: TreeGroupDto): number[] {
  return g.groups.flatMap((s) => [s.id, ...allGroupIds(s)]);
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function ReviewLesson({ lesson }: { lesson: TreeLessonDto }) {
  return (
    <li className={`review-lesson${lesson.missing ? ' is-missing' : ''}`}>
      <span className="review-lesson-title">{lesson.title}</span>
      {lesson.missing ? <span className="review-lesson-flag">arquivo ausente</span> : null}
      {lesson.warnings.includes('indice_no_fim') ? (
        <span className="review-lesson-flag" title="Este vídeo pode demorar alguns segundos para começar">
          <Icon name="info" size={16} />
          <span className="visually-hidden">Este vídeo pode demorar alguns segundos para começar</span>
        </span>
      ) : null}
      {lesson.durationSec ? <span className="review-lesson-dur">{formatDuration(lesson.durationSec)}</span> : null}
    </li>
  );
}

interface BodyProps {
  group: TreeGroupDto;
  open: ReadonlySet<number>;
  toggle: (id: number) => void;
}

function GroupBody({ group, open, toggle }: BodyProps) {
  return (
    <>
      {group.lessons.length > 0 ? (
        <ul className="review-lessons">
          {group.lessons.map((l) => (
            <ReviewLesson key={l.id} lesson={l} />
          ))}
        </ul>
      ) : null}
      <AttachmentList attachments={group.attachments} title="Materiais do módulo" />
      {group.groups.map((g) => (
        <ReviewModule key={g.id} group={g} open={open} toggle={toggle} />
      ))}
    </>
  );
}

function ReviewModule({ group, open, toggle }: BodyProps) {
  const isOpen = open.has(group.id);
  const stats = groupStats(group);
  const materiais = countAttachments(group);
  const bodyId = `review-mod-${group.id}`;
  return (
    <div className="review-module" data-kind={group.kind}>
      <h3 className="review-module-heading">
        <button type="button" className="review-module-toggle" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(group.id)}>
          <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={20} className="review-chevron" />
          <span className="review-module-name">{group.name}</span>
          <span className="review-module-info">
            {group.kind === 'so_anexos' ? <span className="review-tag">só materiais</span> : null}
            {stats.total > 0 ? <span>{plural(stats.total, 'aula', 'aulas')}</span> : null}
            {materiais > 0 ? <span>{plural(materiais, 'material', 'materiais')}</span> : null}
          </span>
        </button>
      </h3>
      {isOpen ? (
        <div id={bodyId} className="review-module-body">
          <GroupBody group={group} open={open} toggle={toggle} />
        </div>
      ) : null}
    </div>
  );
}

/** Árvore em modo revisão: módulos recolhíveis, conteúdo montado só quando aberto. */
export function ReviewTree({ root }: { root: TreeGroupDto }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(() =>
    groupStats(root).total <= LIMITE_ABERTO ? new Set(root.groups.map((g) => g.id)) : new Set(),
  );
  const ids = useMemo(() => allGroupIds(root), [root]);
  const toggle = useCallback((id: number) => {
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  return (
    <section className="review-tree" aria-labelledby="review-tree-title">
      <div className="review-tree-head">
        <h2 id="review-tree-title" className="review-h2">
          Estrutura
        </h2>
        {ids.length > 0 ? (
          <div className="review-tree-actions">
            <button type="button" className="review-link-btn" onClick={() => setOpen(new Set(ids))}>
              Expandir tudo
            </button>
            <button type="button" className="review-link-btn" onClick={() => setOpen(new Set())}>
              Recolher tudo
            </button>
          </div>
        ) : null}
      </div>
      <GroupBody group={root} open={open} toggle={toggle} />
    </section>
  );
}
