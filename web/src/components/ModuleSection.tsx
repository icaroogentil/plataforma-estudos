import type { TreeGroupDto } from '../../../shared/dto';
import { groupStats, type TreeIndex } from '../courseTree';
import { formatRestante } from '../format';
import { AttachmentList } from './AttachmentList';
import { Badge } from './Badge';
import { Icon } from './Icon';
import { LessonRow } from './LessonRow';
import { ProgressBar } from './ProgressBar';

interface ModuleSectionProps {
  group: TreeGroupDto;
  isOpen: (groupId: number) => boolean;
  onToggle: (groupId: number) => void;
  /** Aula para continuar (destacada). */
  currentLessonId?: number;
  depth?: number;
  /** Termo da busca, repassado às linhas de aula e aos anexos. */
  highlight?: string;
  /** Índice da árvore COMPLETA: com a árvore filtrada, números e contagens continuam os do original. */
  index?: TreeIndex;
}

/** Módulo (ou submódulo) recolhível. As linhas só são montadas quando aberto. */
export function ModuleSection({ group, isOpen, onToggle, currentLessonId, depth = 0, highlight, index }: ModuleSectionProps) {
  const open = isOpen(group.id);
  const onlyFiles = group.kind === 'so_anexos';
  const full = index?.groups.get(group.id) ?? group;
  const stats = groupStats(full);
  const percent = stats.available > 0 ? (stats.completed * 100) / stats.available : 0;
  const done = stats.available > 0 && stats.completed === stats.available;
  const bodyId = `m-body-${group.id}`;
  const files = full.attachments.length;

  let time: string | null = null;
  if (!onlyFiles && !done && stats.remainingSec > 0 && !stats.unknownDuration)
    time = `faltam ${formatRestante(stats.remainingSec)}`;

  return (
    <section id={`m-${group.id}`} className="module" data-depth={Math.min(depth, 3)}>
      <div className="module-head">
        <h3 className="module-heading">
          <button
            type="button"
            className="module-toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => onToggle(group.id)}
          >
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={20} className="module-chevron" />
            <span className="module-name">{group.name}</span>
            {onlyFiles ? (
              <span className="module-info">
                <Badge>só materiais</Badge>
                <span className="module-count">
                  {files} {files === 1 ? 'arquivo' : 'arquivos'}
                </span>
              </span>
            ) : (
              <span className="module-info">
                <span className="module-count">
                  {stats.completed} de {stats.available} aulas
                </span>
                {done ? (
                  <Badge tone="accent" icon="check">
                    Concluído
                  </Badge>
                ) : null}
                {time ? <span className="module-time">{time}</span> : null}
              </span>
            )}
          </button>
        </h3>
        {onlyFiles || stats.available === 0 ? null : (
          <span className="module-bar">
            <ProgressBar
              percent={percent}
              size="sm"
              label={`Progresso de ${group.name}`}
              valueText={`${Math.round(percent)}%, ${stats.completed} de ${stats.available} aulas`}
            />
          </span>
        )}
      </div>
      {open ? (
        <div id={bodyId} className="module-body">
          {group.lessons.length > 0 ? (
            <ul className="lesson-list">
              {group.lessons.map((l, i) => (
                <LessonRow
                  key={l.id}
                  lesson={l}
                  number={index?.numbers.get(l.id) ?? i + 1}
                  current={l.id === currentLessonId}
                  highlight={highlight}
                />
              ))}
            </ul>
          ) : null}
          {group.groups.map((g) => (
            <ModuleSection
              key={g.id}
              group={g}
              isOpen={isOpen}
              onToggle={onToggle}
              currentLessonId={currentLessonId}
              depth={depth + 1}
              highlight={highlight}
              index={index}
            />
          ))}
          <AttachmentList
            attachments={group.attachments}
            title={onlyFiles ? 'Materiais' : 'Materiais do módulo'}
            highlight={highlight}
          />
        </div>
      ) : null}
    </section>
  );
}
