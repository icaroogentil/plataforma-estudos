import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

export interface ToastOptions {
  message: string;
  /** `error` é anunciado de forma assertiva. */
  tone?: 'info' | 'success' | 'error';
  action?: { label: string; onAction: () => void };
  /** Padrão: 5000 (10000 com ação). 0 = não fecha sozinho. */
  durationMs?: number;
}

interface ToastApi {
  /** Mostra um aviso (um por vez: substitui o atual) e devolve o id. */
  show: (options: ToastOptions) => number;
  /** Fecha o aviso atual (ou o de id informado). */
  dismiss: (id?: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de <ToastProvider>');
  return ctx;
}

interface Active extends ToastOptions {
  id: number;
}

function ToastItem({ toast, onClose }: { toast: Active; onClose: () => void }) {
  const duration = toast.durationMs ?? (toast.action ? 10000 : 5000);
  const remaining = useRef(duration);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const start = useCallback(() => {
    if (duration <= 0 || timer.current !== undefined) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => closeRef.current(), remaining.current);
  }, [duration]);
  const pause = useCallback(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  }, []);

  useEffect(() => {
    start();
    return () => {
      if (timer.current !== undefined) clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [start]);

  return (
    <div
      className={`toast toast-${toast.tone ?? 'info'}`}
      onMouseEnter={pause}
      onMouseLeave={start}
      onFocus={pause}
      onBlur={start}
    >
      <span className="toast-message">{toast.message}</span>
      {toast.action ? (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.onAction();
            onClose();
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <button type="button" className="toast-close" aria-label="Fechar aviso" onClick={onClose}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}

/**
 * Provê `useToast`. As regiões vivas ficam sempre montadas (leitores de tela só anunciam
 * conteúdo inserido em região já existente): `polite` para avisos, `assertive` para erros.
 * Renderiza num portal fixo acima da barra de ações (`--actionbar-h`).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<Active | null>(null);
  const seq = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    seq.current += 1;
    setActive({ ...options, id: seq.current });
    return seq.current;
  }, []);
  const dismiss = useCallback((id?: number) => {
    setActive((cur) => (cur && (id === undefined || cur.id === id) ? null : cur));
  }, []);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  const isError = active?.tone === 'error';
  const item = active ? <ToastItem key={active.id} toast={active} onClose={() => dismiss(active.id)} /> : null;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="toast-host">
          <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
            {isError ? null : item}
          </div>
          <div className="toast-region" role="alert" aria-live="assertive" aria-atomic="true">
            {isError ? item : null}
          </div>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
