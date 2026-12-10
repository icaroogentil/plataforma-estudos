import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * A cada mudança de rota (menos na carga inicial) move o foco para o <h1> da página
 * ou, se não houver, para o contêiner principal. Assim leitores de tela anunciam a nova página.
 * Páginas que cuidam do próprio foco (a aula, que carrega depois e mantém o foco no player)
 * marcam um elemento com `data-route-focus="self"`: aí o hook não faz nada.
 */
export function useRouteFocus(main: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation();
  const anterior = useRef(pathname);
  useEffect(() => {
    if (anterior.current === pathname) return;
    anterior.current = pathname;
    if (main.current?.querySelector('[data-route-focus="self"]')) return;
    const alvo = main.current?.querySelector<HTMLElement>('h1') ?? main.current;
    if (!alvo) return;
    if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
    alvo.focus({ preventScroll: false });
  }, [pathname, main]);
}
