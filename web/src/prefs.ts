/** Preferências do app em localStorage (por aparelho). Nunca lança exceção. */
export const PREFIXO = 'estudos.';

export type Tema = 'auto' | 'claro' | 'escuro';
export const TEMA_PADRAO: Tema = 'auto';

type Armazenamento = Pick<Storage, 'getItem' | 'setItem'>;

const TEMAS: readonly Tema[] = ['auto', 'claro', 'escuro'];

function padrao(): Armazenamento | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function ler(chave: string, storage: Armazenamento | null): string | null {
  try {
    return storage?.getItem(PREFIXO + chave) ?? null;
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string, storage: Armazenamento | null): void {
  try {
    storage?.setItem(PREFIXO + chave, valor);
  } catch {
    // modo privado/cota cheia: a preferência só não persiste
  }
}

export function lerTema(storage: Armazenamento | null = padrao()): Tema {
  const v = ler('tema', storage);
  return TEMAS.find((t) => t === v) ?? TEMA_PADRAO;
}

export function salvarTema(tema: Tema, storage: Armazenamento | null = padrao()): void {
  gravar('tema', tema, storage);
}
