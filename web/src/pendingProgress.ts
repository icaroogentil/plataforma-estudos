/**
 * Fila local de progresso não enviado (por aparelho): `estudos.pendente.<aulaId>` guarda só o
 * ponto mais recente de cada aula. Nunca lança exceção (modo privado/cota cheia).
 */
import { PREFIXO } from './prefs';

export interface Pendente {
  positionSec: number;
  durationSec: number;
  /** Quando foi gravado (ms desde a época). */
  atualizadoEm: number;
}

const CHAVE = `${PREFIXO}pendente.`;

function padrao(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function valido(v: unknown): v is Pendente {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.positionSec === 'number' && Number.isFinite(o.positionSec) &&
    typeof o.durationSec === 'number' && Number.isFinite(o.durationSec) &&
    typeof o.atualizadoEm === 'number' && Number.isFinite(o.atualizadoEm)
  );
}

export function salvarPendente(lessonId: number, pendente: Pendente, storage: Storage | null = padrao()): void {
  try {
    storage?.setItem(CHAVE + lessonId, JSON.stringify(pendente));
  } catch {
    // sem armazenamento: o reenvio automático em memória continua valendo
  }
}

export function lerPendente(lessonId: number, storage: Storage | null = padrao()): Pendente | null {
  try {
    const bruto = storage?.getItem(CHAVE + lessonId);
    if (!bruto) return null;
    const v: unknown = JSON.parse(bruto);
    return valido(v) ? v : null;
  } catch {
    return null;
  }
}

export function apagarPendente(lessonId: number, storage: Storage | null = padrao()): void {
  try {
    storage?.removeItem(CHAVE + lessonId);
  } catch {
    // ignora
  }
}

export function listarPendentes(storage: Storage | null = padrao()): (Pendente & { lessonId: number })[] {
  const saida: (Pendente & { lessonId: number })[] = [];
  try {
    if (!storage) return saida;
    const ids: number[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k?.startsWith(CHAVE) && /^\d+$/.test(k.slice(CHAVE.length))) ids.push(Number(k.slice(CHAVE.length)));
    }
    for (const lessonId of ids) {
      const p = lerPendente(lessonId, storage);
      if (p) saida.push({ lessonId, ...p });
    }
  } catch {
    // storage inacessível: sem pendentes
  }
  return saida;
}

/**
 * Envia o pendente mais recente de cada aula conhecida e apaga a chave no sucesso
 * (a menos que um pendente mais novo tenha sido gravado durante o envio).
 */
export async function enviarPendentes(
  send: (lessonId: number, body: { positionSec: number; durationSec: number }) => Promise<unknown>,
  storage: Storage | null = padrao(),
): Promise<{ enviados: number; falhas: number }> {
  let enviados = 0;
  let falhas = 0;
  for (const p of listarPendentes(storage)) {
    try {
      await send(p.lessonId, { positionSec: p.positionSec, durationSec: p.durationSec });
      enviados += 1;
      if (lerPendente(p.lessonId, storage)?.atualizadoEm === p.atualizadoEm) apagarPendente(p.lessonId, storage);
    } catch {
      falhas += 1;
    }
  }
  return { enviados, falhas };
}
