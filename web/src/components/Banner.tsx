import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type BannerTone = 'info' | 'warn' | 'danger';

interface BannerProps {
  tone?: BannerTone;
  children: ReactNode;
  /** Ação opcional (ex.: um `<Button size="sm">`). */
  action?: ReactNode;
  /** Se informado, mostra o botão "Dispensar". */
  onDismiss?: () => void;
}

export function Banner({ tone = 'info', children, action, onDismiss }: BannerProps) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon name={tone === 'info' ? 'info' : 'alert-triangle'} className="banner-icon" />
      <div className="banner-text">{children}</div>
      {action ? <div className="banner-action">{action}</div> : null}
      {onDismiss ? (
        <button type="button" className="banner-close" aria-label="Dispensar" onClick={onDismiss}>
          <Icon name="x" size={18} />
        </button>
      ) : null}
    </div>
  );
}
