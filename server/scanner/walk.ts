import fs from 'node:fs/promises';
import path from 'node:path';
import { isIgnoredName } from './classify';
import { compareNatural } from './natural';
import type { FsNode } from './types';

/** Lê uma pasta recursivamente. Links simbólicos e itens especiais são ignorados. Só leitura. */
export async function walkDir(abs: string): Promise<FsNode[]> {
  const entries = await fs.readdir(abs, { withFileTypes: true });
  const out: FsNode[] = [];
  for (const e of entries) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) {
      out.push({ type: 'dir', name: e.name, children: await walkDir(p) });
    } else if (e.isFile()) {
      out.push({ type: 'file', name: e.name, size: (await fs.stat(p)).size });
    }
  }
  return out;
}

/** Cada pasta direta da raiz é um curso. */
export async function listCourseDirs(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && !isIgnoredName(e.name))
    .map((e) => e.name)
    .sort(compareNatural);
}
