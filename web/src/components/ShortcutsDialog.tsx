import { createContext, useCallback, useContext, useEffect, useId, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import '../styles/shortcuts.css';
import { Icon } from './Icon';

interface Atalho {
  teclas: string[][];
  acao: string;
}
interface Grupo {
  titulo: string;
  itens: Atalho[];
}

/** Lista da seção 5.8 da proposta de UX/UI. Cada item de `teclas` é uma alternativa ("ou"). */
const GRUPOS: Grupo[] = [
  {
    titulo: 'Reprodução',
    itens: [
      { teclas: [['Espaço'], ['K']], acao: 'Tocar/pausar' },
      { teclas: [['←'], ['→']], acao: 'Voltar/avançar 5 s' },
      { teclas: [['J'], ['L']], acao: 'Voltar/avançar 10 s' },
      { teclas: [['Shift', '<'], ['Shift', '>']], acao: 'Diminuir/aumentar velocidade' },
      { teclas: [['0'], ['9']], acao: 'Ir para 0% a 90% do vídeo (0 a 9)' },
    ],
  },
  {
    titulo: 'Tela',
    itens: [
      { teclas: [['M']], acao: 'Mudo' },
      { teclas: [['F']], acao: 'Tela cheia' },
      { teclas: [['I']], acao: 'Picture-in-Picture' },
      { teclas: [['T']], acao: 'Modo teatro (recolher a lateral)' },
    ],
  },
  {
    titulo: 'Aulas e ajuda',
    itens: [
      { teclas: [['Shift', 'N'], ['Shift', 'P']], acao: 'Próxima/anterior aula' },
      { teclas: [['Shift', 'C']], acao: 'Marcar/desmarcar concluída' },
      { teclas: [['/']], acao: 'Buscar no conteúdo do curso (na tela do curso)' },
      { teclas: [['?']], acao: 'Mostrar atalhos' },
      { teclas: [['Esc']], acao: 'Fechar menu/diálogo; cancelar a contagem do cartão de fim' },
    ],
  },
];

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Referência rápida dos atalhos: <dialog> modal, fecha com Esc e devolve o foco a quem o abriu. */
export function ShortcutsDialog({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const origem = useRef<HTMLElement | null>(null);
  const aberto = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const aoFechar = useCallback(() => {
    if (!aberto.current) return;
    aberto.current = false;
    const alvo = origem.current;
    origem.current = null;
    if (alvo?.isConnected) alvo.focus();
    onCloseRef.current();
  }, []);

  const fechar = useCallback(() => {
    const d = ref.current;
    if (!d) return;
    if (typeof d.close === 'function') d.close();
    else {
      d.removeAttribute('open');
      aoFechar();
    }
  }, [aoFechar]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !aberto.current) {
      origem.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      aberto.current = true;
      if (typeof d.showModal === 'function') {
        try {
          d.showModal();
        } catch {
          d.setAttribute('open', '');
        }
      } else d.setAttribute('open', '');
      d.querySelector<HTMLElement>('.shortcuts-close')?.focus();
    } else if (!open && aberto.current) {
      fechar();
    }
  }, [open, fechar]);

  const aoTeclar = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
      return;
    }
    if (e.key !== 'Tab') return;
    const itens = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCAVEIS)];
    if (itens.length === 0) return;
    const primeiro = itens[0];
    const ultimo = itens[itens.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  };

  const aoClicar = (e: MouseEvent<HTMLDialogElement>) => {
    // Só o clique no fundo (o próprio <dialog>) fecha; o conteúdo fica dentro de .shortcuts-body.
    if (e.target === e.currentTarget) fechar();
  };

  return (
    <dialog
      ref={ref}
      className="shortcuts-dialog"
      aria-labelledby={titulo}
      onKeyDown={aoTeclar}
      onClick={aoClicar}
      onCancel={(e) => {
        e.preventDefault();
        fechar();
      }}
      onClose={aoFechar}
    >
      {open ? (
        <div className="shortcuts-body">
          <div className="shortcuts-head">
            <h2 id={titulo} className="shortcuts-title">Atalhos de teclado</h2>
            <button type="button" className="shortcuts-close" onClick={fechar}>
              <Icon name="x" size={18} />
              <span>Fechar</span>
            </button>
          </div>
          <p className="shortcuts-note">Na página da aula, quando o foco não está em um campo de texto.</p>
          {GRUPOS.map((g) => (
            <table key={g.titulo} className="shortcuts-table">
              <caption>{g.titulo}</caption>
              <thead className="visually-hidden">
                <tr>
                  <th scope="col">Tecla</th>
                  <th scope="col">Ação</th>
                </tr>
              </thead>
              <tbody>
                {g.itens.map((it) => (
                  <tr key={it.acao}>
                    <th scope="row">
                      {it.teclas.map((combo, i) => (
                        <span key={i}>
                          {i > 0 ? <span className="shortcuts-sep"> / </span> : null}
                          {combo.map((t, j) => (
                            <span key={j}>
                              {j > 0 ? ' + ' : null}
                              <kbd>{t}</kbd>
                            </span>
                          ))}
                        </span>
                      ))}
                    </th>
                    <td>{it.acao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      ) : null}
    </dialog>
  );
}

/** Abre a ajuda de atalhos de qualquer lugar sob o AppShell (sem provedor, não faz nada). */
export const ShortcutsHelpContext = createContext<() => void>(() => undefined);
export function useShortcutsHelp(): () => void {
  return useContext(ShortcutsHelpContext);
}
