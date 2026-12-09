export interface KnownItem {
  id: number;
  path: string;
  fingerprint: string;
}
export interface ScannedItem {
  path: string;
  fingerprint: string;
}
export interface ReconcileResult {
  /** Caminho escaneado → id existente, ou null se for um item novo. */
  idByPath: Map<string, number | null>;
  /** Ids conhecidos que não apareceram na varredura. */
  missingIds: number[];
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}

export function reconcile(known: KnownItem[], scanned: ScannedItem[]): ReconcileResult {
  const idByPath = new Map<string, number | null>();
  const knownByPath = new Map(known.map((k) => [k.path, k]));
  const used = new Set<number>();
  const pending: ScannedItem[] = [];

  for (const s of scanned) {
    const k = knownByPath.get(s.path);
    if (k) {
      idByPath.set(s.path, k.id);
      used.add(k.id);
    } else {
      pending.push(s);
    }
  }

  const orphans = known.filter((k) => !used.has(k.id));
  const orphansByFp = groupBy(orphans, (k) => k.fingerprint);
  const pendingByFp = groupBy(pending, (s) => s.fingerprint);

  for (const s of pending) {
    const o = orphansByFp.get(s.fingerprint);
    const p = pendingByFp.get(s.fingerprint);
    if (o?.length === 1 && p?.length === 1) {
      idByPath.set(s.path, o[0].id);
      used.add(o[0].id);
    } else {
      idByPath.set(s.path, null);
    }
  }

  return { idByPath, missingIds: known.filter((k) => !used.has(k.id)).map((k) => k.id) };
}
