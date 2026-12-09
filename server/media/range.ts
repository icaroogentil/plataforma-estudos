export type RangeResult =
  | { kind: 'full' }
  | { kind: 'partial'; start: number; end: number }
  | { kind: 'invalid' };

export function parseRange(header: string | undefined, size: number): RangeResult {
  if (!header) return { kind: 'full' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return { kind: 'full' }; // vários intervalos ou sintaxe desconhecida: responde tudo
  const [, s, e] = m;
  if (s === '' && e === '') return { kind: 'invalid' };

  if (s === '') {
    const suffix = Number(e);
    if (suffix === 0 || size === 0) return { kind: 'invalid' };
    return { kind: 'partial', start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(s);
  if (start >= size) return { kind: 'invalid' };
  const end = e === '' ? size - 1 : Number(e);
  if (end < start) return { kind: 'invalid' };
  return { kind: 'partial', start, end: Math.min(end, size - 1) };
}
