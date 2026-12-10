import { useEffect } from 'react';

export const NOME_APP = 'Estudos';

/**
 * Define o document.title da página: "titulo · contexto · Estudos".
 * Sem título (ainda carregando), usa só o nome do app.
 */
export function usePageTitle(titulo: string | undefined, contexto?: string): void {
  useEffect(() => {
    document.title = [titulo, contexto, NOME_APP].filter(Boolean).join(' · ');
  }, [titulo, contexto]);
}
