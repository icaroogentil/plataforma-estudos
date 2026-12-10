import { useCallback, useEffect, useState } from 'react';
import { lerTema, salvarTema, type Tema } from '../prefs';

export type TemaResolvido = 'light' | 'dark';

const COR_TEMA: Record<TemaResolvido, string> = { light: '#F7F5F0', dark: '#151412' };
const CONSULTA = '(prefers-color-scheme: dark)';

function sistemaEscuro(): boolean {
  return typeof matchMedia === 'function' && matchMedia(CONSULTA).matches;
}

export function resolverTema(tema: Tema, escuroNoSistema: boolean): TemaResolvido {
  return tema === 'escuro' || (tema === 'auto' && escuroNoSistema) ? 'dark' : 'light';
}

function aplicar(resolvido: TemaResolvido): void {
  document.documentElement.dataset.theme = resolvido;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_TEMA[resolvido]);
}

export function useTheme() {
  const [tema, setTemaState] = useState<Tema>(() => lerTema());

  useEffect(() => {
    aplicar(resolverTema(tema, sistemaEscuro()));
    if (tema !== 'auto' || typeof matchMedia !== 'function') return;
    const mq = matchMedia(CONSULTA);
    const aoMudar = (e: { matches: boolean }) => aplicar(resolverTema('auto', e.matches));
    mq.addEventListener('change', aoMudar);
    return () => mq.removeEventListener('change', aoMudar);
  }, [tema]);

  const setTema = useCallback((novo: Tema) => {
    salvarTema(novo);
    setTemaState(novo);
  }, []);

  return { tema, setTema };
}
