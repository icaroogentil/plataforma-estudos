import { Link } from 'react-router-dom';
import { Button, buttonClassName } from './Button';
import { Icon } from './Icon';

interface LessonActionsProps {
  completed: boolean;
  prevId: number | null;
  nextId: number | null;
  /** Título da próxima aula, usado como dica no botão. */
  nextTitle?: string;
  onToggle: () => void;
  /** Desabilita Concluir (ex.: durante a transição entre aulas). */
  toggleDisabled?: boolean;
}

/**
 * Anterior · Concluir · Próxima. No desktop fica em linha sob o vídeo; no celular, o CSS
 * (`lesson.css`) fixa a mesma barra embaixo, só com ícones nos lados. Um único conjunto de
 * elementos, para não duplicar controles na árvore de acessibilidade.
 */
export function LessonActions({ completed, prevId, nextId, nextTitle, onToggle, toggleDisabled = false }: LessonActionsProps) {
  const prev = (
    <>
      <Icon name="chevron-left" />
      <span className="la-text">Anterior</span>
    </>
  );
  const next = (
    <>
      <span className="la-text">Próxima</span>
      <Icon name="chevron-right" />
    </>
  );
  return (
    <div className="lesson-actions" role="group" aria-label="Ações da aula">
      {prevId ? (
        <Link to={`/aula/${prevId}`} className={buttonClassName({ variant: 'secondary', className: 'la-prev' })}>
          {prev}
        </Link>
      ) : (
        <Button variant="secondary" className="la-prev" disabled>
          {prev}
        </Button>
      )}
      <Button
        variant="secondary"
        className="la-toggle"
        icon={completed ? 'check-circle' : 'check'}
        aria-label={completed ? 'Desmarcar como concluída' : 'Marcar como concluída'}
        disabled={toggleDisabled}
        aria-disabled={toggleDisabled || undefined}
        onClick={onToggle}
      >
        <span className="la-long">{completed ? 'Concluída' : 'Marcar como concluída'}</span>
        <span className="la-short" aria-hidden="true">{completed ? 'Concluída' : 'Concluir'}</span>
      </Button>
      {nextId ? (
        <Link
          to={`/aula/${nextId}`}
          title={nextTitle ? `Próxima: ${nextTitle}` : undefined}
          className={buttonClassName({ variant: completed ? 'primary' : 'secondary', className: 'la-next' })}
        >
          {next}
        </Link>
      ) : (
        <Button variant="secondary" className="la-next" disabled>
          {next}
        </Button>
      )}
    </div>
  );
}
