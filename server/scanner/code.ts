import { baseName } from './classify';

const DEFAULT_CODE = /^[A-Za-z]+\d+(?:[A-Za-z]+\d+)*/;

export function extractCode(fileName: string, pattern?: RegExp): string | null {
  const m = baseName(fileName).match(pattern ?? DEFAULT_CODE);
  if (!m) return null;
  return (m[1] ?? m[0]).toUpperCase();
}

export function lessonTitle(fileName: string, code: string | null): string {
  const base = baseName(fileName);
  let t = base;
  if (code && base.toUpperCase().startsWith(code)) t = base.slice(code.length);
  t = t.replace(/^[\s\-–—_:.]+/, '').replace(/\s+/g, ' ').trim();
  return t || base;
}
