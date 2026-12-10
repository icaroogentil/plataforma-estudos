import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBreadcrumb } from '../hooks/useBreadcrumb';
import { useRouteFocus } from '../hooks/useRouteFocus';
import { Icon } from './Icon';
import { ShortcutsDialog, ShortcutsHelpContext } from './ShortcutsDialog';
import { ThemeMenu } from './ThemeMenu';

export function AppShell({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const trilha = useBreadcrumb();
  useRouteFocus(main);
  const [ajuda, setAjuda] = useState(false);
  const abrirAjuda = useCallback(() => setAjuda(true), []);
  const fecharAjuda = useCallback(() => setAjuda(false), []);

  const naBiblioteca = trilha.length === 1;
  // Voltar sobe um nível (Aula -> Curso -> Biblioteca), não o histórico.
  const pai = [...trilha.slice(0, -1)].reverse().find((p) => p.to) ?? undefined;

  return (
    <ShortcutsHelpContext.Provider value={abrirAjuda}>
      <div className="app-shell">
        <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
        <header className="app-header">
          <div className="app-header-inner">
            {pai?.to ? (
              <Link to={pai.to} className="app-back" aria-label={`Voltar para ${pai.rotulo}`}>
                <Icon name="arrow-left" />
              </Link>
            ) : null}
            <Link to="/" className={naBiblioteca ? 'app-brand' : 'app-brand app-brand-compact'}>Estudos</Link>
            <nav className="app-trail" aria-label="Trilha">
              <ol>
                {trilha.map((p, i) => {
                  const ultimo = i === trilha.length - 1;
                  return (
                    <li key={i}>
                      {i > 0 ? <Icon name="chevron-right" size={16} className="app-trail-sep" /> : null}
                      {ultimo || !p.to ? (
                        <span aria-current={ultimo ? 'page' : undefined}>{p.rotulo}</span>
                      ) : (
                        <Link to={p.to}>{p.rotulo}</Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
            <button type="button" className="app-shortcuts-btn" onClick={abrirAjuda} aria-haspopup="dialog">
              <Icon name="keyboard" size={18} />
              <span>Atalhos</span>
            </button>
            <ThemeMenu />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} ref={main}>
          {children}
        </main>
        <ShortcutsDialog open={ajuda} onClose={fecharAjuda} />
      </div>
    </ShortcutsHelpContext.Provider>
  );
}
