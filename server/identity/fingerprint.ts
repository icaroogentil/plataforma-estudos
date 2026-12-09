import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';

const CHUNK = 1024 * 1024;

async function readAt(fh: fs.FileHandle, length: number, position: number): Promise<Buffer> {
  const buf = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await fh.read(buf, offset, length - offset, position + offset);
    if (bytesRead === 0) break;
    offset += bytesRead;
  }
  return buf.subarray(0, offset);
}

/** `${tamanho}:${sha256 dos primeiros e últimos 1 MiB}` (arquivo inteiro se tiver até 2 MiB). */
export async function fingerprint(absPath: string): Promise<string> {
  const fh = await fs.open(absPath, 'r');
  try {
    const { size } = await fh.stat();
    const hash = createHash('sha256');
    if (size <= 2 * CHUNK) {
      hash.update(await readAt(fh, size, 0));
    } else {
      hash.update(await readAt(fh, CHUNK, 0));
      hash.update(await readAt(fh, CHUNK, size - CHUNK));
    }
    return `${size}:${hash.digest('hex')}`;
  } finally {
    await fh.close();
  }
}
