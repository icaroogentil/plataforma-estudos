import type { CourseOverrides } from './types';

const KEYS = new Set(['ignore', 'forceGroup', 'codePattern']);

function stringList(value: unknown, key: string): string[] {
  if (!Array.isArray(value) || !value.every((x) => typeof x === 'string')) {
    throw new Error(`"${key}" deve ser uma lista de textos`);
  }
  return value as string[];
}

export function parseOverrides(raw: unknown): CourseOverrides {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Ajustes devem ser um objeto JSON');
  }
  const o = raw as Record<string, unknown>;
  for (const key of Object.keys(o)) {
    if (!KEYS.has(key)) throw new Error(`Ajuste desconhecido: "${key}"`);
  }
  const out: CourseOverrides = {};
  if (o.ignore !== undefined) out.ignore = stringList(o.ignore, 'ignore');
  if (o.forceGroup !== undefined) out.forceGroup = stringList(o.forceGroup, 'forceGroup');
  if (o.codePattern !== undefined) {
    if (typeof o.codePattern !== 'string') throw new Error('"codePattern" deve ser um texto');
    new RegExp(o.codePattern); // lança se inválido
    out.codePattern = o.codePattern;
  }
  return out;
}
