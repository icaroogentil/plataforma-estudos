/**
 * Fila local de progresso não enviado (por aparelho): `estudos.pendente.<aulaId>` guarda só o
 * ponto mais recente de cada aula. Nunca lança exceção (modo privado/cota cheia).
 */
import { recusaDefinitiva } from './api';
import { PREFIXO } from './prefs';

export interface Pendente {
  positionSec: number;
  durationSec: number;
  /** Quando a posição foi observada no aparelho (ms desde a época); vira `observedAgoMs` (idade) só na hora do envio. */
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
  const ok = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  return ok(o.positionSec) && ok(o.durationSec) && ok(o.atualizadoEm);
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
 * Envia o pendente mais recente de cada aula conhecida (com a idade da observação, para o
 * servidor ignorá-lo se já tiver algo mais novo) e apaga a chave no sucesso ou na recusa
 * definitiva do servidor (4xx, exceto 408/429), a menos que um pendente mais novo tenha sido
 * gravado durante o envio. Erro de rede e 5xx mantêm a chave para nova tentativa.
 */
export async function enviarPendentes(
  send: (
    lessonId: number,
    body: { positionSec: number; durationSec: number; observedAgoMs: number },
    observedAt: number,
  ) => Promise<unknown>,
  storage: Storage | null = padrao(),
): Promise<{ enviados: number; falhas: number; descartados: number }> {
  let enviados = 0;
  let falhas = 0;
  let descartados = 0;
  const apagarSeIgual = (p: Pendente & { lessonId: number }) => {
    if (lerPendente(p.lessonId, storage)?.atualizadoEm === p.atualizadoEm) apagarPendente(p.lessonId, storage);
  };
  for (const p of listarPendentes(storage)) {
    try {
      // Idade calculada AGORA, no relógio do aparelho: nenhuma hora absoluta vai pela rede.
      const observedAgoMs = Math.max(0, Date.now() - p.atualizadoEm);
      await send(p.lessonId, { positionSec: p.positionSec, durationSec: p.durationSec, observedAgoMs }, p.atualizadoEm);
      enviados += 1;
      apagarSeIgual(p);
    } catch (e) {
      if (recusaDefinitiva(e)) {
        descartados += 1;
        apagarSeIgual(p);
      } else falhas += 1;
    }
  }
  return { enviados, falhas, descartados };
}
