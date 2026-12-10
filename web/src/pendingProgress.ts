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

/**
 * Reserva em memória, por armazenamento e aula: guarda o último corpo cuja gravação no storage falhou
 * (cota cheia, modo privado), para o reenvio automático ainda enxergá-lo. Some quando a gravação no storage volta a funcionar.
 */
const memoria = new Map<Storage | null, Map<number, Pendente>>();
const reserva = (storage: Storage | null) => {
  let m = memoria.get(storage);
  if (!m) memoria.set(storage, (m = new Map()));
  return m;
};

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
  // Falhas que terminam fora de ordem: o ponto mais velho nunca sobrescreve o mais novo já guardado.
  const existente = lerPendente(lessonId, storage);
  if (existente && pendente.atualizadoEm < existente.atualizadoEm) return;
  try {
    if (!storage) throw new Error('sem armazenamento');
    storage.setItem(CHAVE + lessonId, JSON.stringify(pendente));
    reserva(storage).delete(lessonId);
  } catch {
    // sem armazenamento: o último corpo fica só em memória e o reenvio automático ainda o enxerga
    reserva(storage).set(lessonId, pendente);
  }
}

export function lerPendente(lessonId: number, storage: Storage | null = padrao()): Pendente | null {
  let doStorage: Pendente | null = null;
  try {
    const bruto = storage?.getItem(CHAVE + lessonId);
    if (bruto) {
      const v: unknown = JSON.parse(bruto);
      if (valido(v)) doStorage = v;
    }
  } catch {
    // ilegível: vale só a reserva em memória
  }
  const daMemoria = memoria.get(storage)?.get(lessonId) ?? null;
  return daMemoria && (!doStorage || daMemoria.atualizadoEm >= doStorage.atualizadoEm) ? daMemoria : doStorage;
}

export function apagarPendente(lessonId: number, storage: Storage | null = padrao()): void {
  memoria.get(storage)?.delete(lessonId);
  try {
    storage?.removeItem(CHAVE + lessonId);
  } catch {
    // ignora
  }
}

export function listarPendentes(storage: Storage | null = padrao()): (Pendente & { lessonId: number })[] {
  const saida: (Pendente & { lessonId: number })[] = [];
  const ids = new Set<number>(memoria.get(storage)?.keys());
  try {
    if (storage) {
      const lixo: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (!k?.startsWith(CHAVE)) continue;
        const sufixo = k.slice(CHAVE.length);
        if (/^\d+$/.test(sufixo) && lerPendente(Number(sufixo), storage)) ids.add(Number(sufixo));
        else lixo.push(k); // chave com id inválido ou conteúdo ilegível: nunca será enviada
      }
      for (const k of lixo) storage.removeItem(k);
    }
  } catch {
    // storage inacessível: só a reserva em memória
  }
  for (const lessonId of ids) {
    const p = lerPendente(lessonId, storage);
    if (p) saida.push({ lessonId, ...p });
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
