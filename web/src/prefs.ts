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

export const VELOCIDADE_PADRAO = 1;
export const VELOCIDADE_MIN = 0.5;
export const VELOCIDADE_MAX = 3;
export const VOLUME_PADRAO = 1;
export const MUDO_PADRAO = false;

/** Lê um número finito dentro de [min, max]; texto vazio ou inválido vira null. */
function lerNumero(chave: string, min: number, max: number, storage: Armazenamento | null): number | null {
  const bruto = ler(chave, storage);
  if (bruto === null || bruto.trim() === '') return null;
  const n = Number(bruto);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export function lerVelocidade(storage: Armazenamento | null = padrao()): number {
  return lerNumero('velocidade', VELOCIDADE_MIN, VELOCIDADE_MAX, storage) ?? VELOCIDADE_PADRAO;
}

export function salvarVelocidade(velocidade: number, storage: Armazenamento | null = padrao()): void {
  if (!Number.isFinite(velocidade) || velocidade < VELOCIDADE_MIN || velocidade > VELOCIDADE_MAX) return;
  gravar('velocidade', String(velocidade), storage);
}

export function lerVolume(storage: Armazenamento | null = padrao()): number {
  return lerNumero('volume', 0, 1, storage) ?? VOLUME_PADRAO;
}

export function salvarVolume(volume: number, storage: Armazenamento | null = padrao()): void {
  if (!Number.isFinite(volume) || volume < 0 || volume > 1) return;
  gravar('volume', String(volume), storage);
}

export function lerMudo(storage: Armazenamento | null = padrao()): boolean {
  const v = ler('mudo', storage);
  return v === 'true' ? true : v === 'false' ? false : MUDO_PADRAO;
}

export function salvarMudo(mudo: boolean, storage: Armazenamento | null = padrao()): void {
  gravar('mudo', String(mudo), storage);
}

/** Ids dos grupos (módulos) abertos na tela do curso. null = nunca salvo (primeira visita). */
export function lerAbertos(cursoId: number, storage: Armazenamento | null = padrao()): number[] | null {
  const bruto = ler(`abertos.${cursoId}`, storage);
  if (bruto === null) return null;
  try {
    const v: unknown = JSON.parse(bruto);
    if (Array.isArray(v) && v.every((x) => Number.isInteger(x))) return v as number[];
  } catch {
    // JSON inválido: trata como nunca salvo
  }
  return null;
}

export function salvarAbertos(cursoId: number, ids: number[], storage: Armazenamento | null = padrao()): void {
  gravar(`abertos.${cursoId}`, JSON.stringify(ids), storage);
}

export const AUTO_PROXIMA_PADRAO = true;

/** Avançar sozinho para a próxima aula ao fim do vídeo (com contagem cancelável). */
export function lerAutoProxima(storage: Armazenamento | null = padrao()): boolean {
  const v = ler('autoProxima', storage);
  return v === 'true' ? true : v === 'false' ? false : AUTO_PROXIMA_PADRAO;
}

export function salvarAutoProxima(ligada: boolean, storage: Armazenamento | null = padrao()): void {
  gravar('autoProxima', String(ligada), storage);
}

export const OCULTAR_CONCLUIDAS_PADRAO = false;

/** A chave leva o id do curso: só inteiros seguros não negativos entram (nada de texto livre na chave). */
function chaveOcultar(cursoId: number): string | null {
  return Number.isSafeInteger(cursoId) && cursoId >= 0 ? `ocultarConcluidas.${cursoId}` : null;
}

/** "Ocultar concluídas" da lista do curso, por curso. */
export function lerOcultarConcluidas(cursoId: number, storage: Armazenamento | null = padrao()): boolean {
  const chave = chaveOcultar(cursoId);
  const v = chave ? ler(chave, storage) : null;
  return v === 'true' ? true : v === 'false' ? false : OCULTAR_CONCLUIDAS_PADRAO;
}

export function salvarOcultarConcluidas(cursoId: number, ocultar: boolean, storage: Armazenamento | null = padrao()): void {
  const chave = chaveOcultar(cursoId);
  if (chave) gravar(chave, String(ocultar), storage);
}

export const TEATRO_PADRAO = false;

/** Modo teatro da aula (lateral recolhida e vídeo mais largo). */
export function lerTeatro(storage: Armazenamento | null = padrao()): boolean {
  const v = ler('teatro', storage);
  return v === 'true' ? true : v === 'false' ? false : TEATRO_PADRAO;
}

export function salvarTeatro(ligado: boolean, storage: Armazenamento | null = padrao()): void {
  gravar('teatro', String(ligado), storage);
}
