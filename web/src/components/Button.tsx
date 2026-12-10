import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm' | 'icon';

interface ClassOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
}

/** Classes do botão, para aplicar em `<a>` ou `<Link>` sem duplicar o visual. */
export function buttonClassName({ variant = 'primary', size = 'md', block = false, className }: ClassOptions = {}): string {
  return ['btn', `btn-${variant}`, `btn-${size}`, block ? 'btn-block' : '', className ?? ''].filter(Boolean).join(' ');
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** `icon` = quadrado de 44x44 só com ícone (exige aria-label). */
  size?: ButtonSize;
  /** Largura total. */
  block?: boolean;
  /** Ícone à esquerda do rótulo (ou único conteúdo em size="icon"). */
  icon?: IconName;
  loading?: boolean;
  /** Rótulo no estado de carregamento ("Confirmando…"); sem ele, mantém os filhos. */
  loadingLabel?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  icon,
  loading = false,
  loadingLabel,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={buttonClassName({ variant, size, block, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <span className="btn-spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} /> : null}
      {size === 'icon' ? null : loading && loadingLabel !== undefined ? loadingLabel : children}
    </button>
  );
}
