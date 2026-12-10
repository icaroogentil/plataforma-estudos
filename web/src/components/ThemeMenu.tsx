import { useEffect, useId, useRef, useState } from 'react';
import { useTheme } from '../hooks/useTheme';
import type { Tema } from '../prefs';
import { Icon, type IconName } from './Icon';

const OPCOES: { valor: Tema; rotulo: string }[] = [
  { valor: 'claro', rotulo: 'Claro' },
  { valor: 'escuro', rotulo: 'Escuro' },
  { valor: 'auto', rotulo: 'Automático (segue o sistema)' },
];

const ICONE: Record<Tema, IconName> = { claro: 'sun', escuro: 'moon', auto: 'monitor' };

export function ThemeMenu() {
  const { tema, setTema } = useTheme();
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAberto(false);
      botao.current?.focus();
    };
    const aoClicarFora = (e: Event) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('keydown', aoTeclar);
    document.addEventListener('mousedown', aoClicarFora);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.removeEventListener('mousedown', aoClicarFora);
    };
  }, [aberto]);

  return (
    <div className="theme-menu" ref={raiz}>
      <button
        ref={botao}
        type="button"
        className="theme-menu-btn"
        aria-label="Aparência"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? menuId : undefined}
        onClick={() => setAberto((a) => !a)}
      >
        <Icon name={ICONE[tema]} />
      </button>
      {aberto && (
        <div className="theme-menu-list" id={menuId} role="menu" aria-label="Aparência">
          {OPCOES.map((o) => (
            <button
              key={o.valor}
              type="button"
              role="menuitemradio"
              aria-checked={tema === o.valor}
              onClick={() => {
                setTema(o.valor);
                setAberto(false);
                botao.current?.focus();
              }}
            >
              <span className="theme-menu-check" aria-hidden="true">{tema === o.valor ? '✓' : ''}</span>
              {o.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
