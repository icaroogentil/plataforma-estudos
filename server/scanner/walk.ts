import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isIgnoredName } from './classify';
import { compareNatural } from './natural';
import type { FsNode } from './types';

/**
 * Lê uma pasta recursivamente. Links simbólicos e itens especiais são ignorados. Só leitura.
 * Falhas de readdir/stat são reportadas em `onError` e a entrada é ignorada.
 */
export async function walkDir(abs: string, onError?: (path: string, err: unknown) => void): Promise<FsNode[]> {
  let entries: Dirent[];
  try {
    entries = await fs.readdir(abs, { withFileTypes: true });
  } catch (err) {
    onError?.(abs, err);
    return [];
  }
  const out: FsNode[] = [];
  for (const e of entries) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) {
      out.push({ type: 'dir', name: e.name, children: await walkDir(p, onError) });
    } else if (e.isFile()) {
      try {
        out.push({ type: 'file', name: e.name, size: (await fs.stat(p)).size });
      } catch (err) {
        onError?.(p, err);
      }
    }
  }
  return out;
}

const SYSTEM_DIRS = new Set(['$recycle.bin', 'system volume information']);

/** Cada pasta direta da raiz é um curso. */
export async function listCourseDirs(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && !isIgnoredName(e.name) && !SYSTEM_DIRS.has(e.name.toLowerCase()))
    .map((e) => e.name)
    .sort(compareNatural);
}
