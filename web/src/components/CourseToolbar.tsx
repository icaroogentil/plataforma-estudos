import { useEffect, useRef, useState } from 'react';
import '../styles/toolbar.css';
import { Icon } from './Icon';

/** Pausa depois da última tecla antes de filtrar (a lista pode ter centenas de aulas). */
export const DEBOUNCE_MS = 150;

interface CourseToolbarProps {
  /** Texto da busca já aplicado (depois do debounce). */
  texto: string;
  onTexto: (texto: string) => void;
  /** Aulas + anexos que casam; null quando não há busca com texto. */
  resultados: number | null;
  ocultarConcluidas: boolean;
  onOcultarConcluidas: (ligado: boolean) => void;
  onExpandirTudo: () => void;
  onRecolherTudo: () => void;
}

function mensagem(texto: string, resultados: number | null): string {
  if (!texto.trim() || resultados === null) return '';
  if (resultados === 0) return `Nenhum resultado para “${texto.trim()}”`;
  return resultados === 1 ? '1 resultado' : `${resultados} resultados`;
}

function emCampoDeTexto(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

/** Ferramentas da lista do curso: busca, ocultar concluídas, expandir/recolher tudo. */
export function CourseToolbar({
  texto,
  onTexto,
  resultados,
  ocultarConcluidas,
  onOcultarConcluidas,
  onExpandirTudo,
  onRecolherTudo,
}: CourseToolbarProps) {
  const [valor, setValor] = useState(texto);
  const campo = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onTextoRef = useRef(onTexto);
  onTextoRef.current = onTexto;

  // O texto pode mudar por fora (ex.: "Limpar filtros" da página).
  useEffect(() => setValor(texto), [texto]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Atalho "/" (desktop): foca a busca, exceto quando já se digita em outro campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || emCampoDeTexto(e.target)) return;
      e.preventDefault();
      campo.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const limpar = () => {
    clearTimeout(timer.current);
    setValor('');
    onTextoRef.current('');
    campo.current?.focus();
  };

  const digitar = (v: string) => {
    setValor(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onTextoRef.current(v), DEBOUNCE_MS);
  };

  const buscando = texto.trim() !== '';

  return (
    <div className="course-toolbar" role="search">
      <div className="course-search">
        <Icon name="search" size={20} className="course-search-icon" />
        <input
          ref={campo}
          type="search"
          name="busca"
          className="course-search-input"
          aria-label="Buscar neste curso"
          placeholder="Buscar aula ou material…"
          autoComplete="off"
          spellCheck={false}
          value={valor}
          onChange={(e) => digitar(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && valor !== '') {
              e.preventDefault();
              limpar();
            }
          }}
        />
        {valor !== '' ? (
          <button type="button" className="course-search-clear" aria-label="Limpar busca" onClick={limpar}>
            <Icon name="x" size={18} />
          </button>
        ) : null}
      </div>
      <label className="course-switch">
        <input
          type="checkbox"
          role="switch"
          checked={ocultarConcluidas}
          onChange={(e) => onOcultarConcluidas(e.target.checked)}
        />
        <span>Ocultar concluídas</span>
      </label>
      <div className="course-expand">
        <button type="button" className="course-link-btn" disabled={buscando} onClick={onExpandirTudo}>
          Expandir tudo
        </button>
        <button type="button" className="course-link-btn" disabled={buscando} onClick={onRecolherTudo}>
          Recolher tudo
        </button>
      </div>
      <p className="course-toolbar-live" role="status" aria-live="polite">
        {mensagem(texto, resultados)}
      </p>
    </div>
  );
}
