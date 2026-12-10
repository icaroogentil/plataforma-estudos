import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface ErrorStateProps {
  title: string;
  description?: string;
  /** Se informado, mostra o botão de nova tentativa. */
  onRetry?: () => void;
  retryLabel?: string;
  icon?: IconName;
  /** true (padrão) = role="alert" (erro de carregamento); false = role="status". */
  alert?: boolean;
}

export function ErrorState({ title, description, onRetry, retryLabel = 'Tentar de novo', icon = 'alert-triangle', alert = true }: ErrorStateProps) {
  return (
    <div className="error-state" role={alert ? 'alert' : 'status'}>
      <Icon name={icon} size={32} className="error-state-icon" />
      <h2 className="error-state-title">{title}</h2>
      {description ? <p className="error-state-desc">{description}</p> : null}
      {onRetry ? (
        <Button variant="secondary" icon="refresh" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
