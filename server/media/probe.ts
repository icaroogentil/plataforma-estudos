import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { extOf } from '../scanner/classify';

const exec = promisify(execFile);

export interface ProbeResult {
  durationSec: number | null;
  indexAtEnd: boolean;
}
export interface Probe {
  probe(absPath: string): Promise<ProbeResult>;
}

/** false só quando o átomo `mdat` aparece antes do `moov` (índice no fim do arquivo). */
export async function moovBeforeMdat(absPath: string): Promise<boolean> {
  const fh = await fs.open(absPath, 'r');
  try {
    const { size } = await fh.stat();
    let pos = 0;
    while (pos + 8 <= size) {
      const head = Buffer.alloc(16);
      const { bytesRead } = await fh.read(head, 0, 16, pos);
      if (bytesRead < 8) return true;
      let atomSize = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      if (atomSize === 1) {
        if (bytesRead < 16) return true;
        atomSize = Number(head.readBigUInt64BE(8));
      } else if (atomSize === 0) {
        return true;
      }
      if (atomSize < 8) return true; // arquivo estranho: não avisa
      pos += atomSize;
    }
    return true;
  } finally {
    await fh.close();
  }
}

export function createFfprobe(ffprobePath: string): Probe {
  return {
    async probe(absPath) {
      let durationSec: number | null = null;
      try {
        const { stdout } = await exec(
          ffprobePath,
          ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', absPath],
          { timeout: 30_000 },
        );
        const n = Number(stdout.trim());
        durationSec = Number.isFinite(n) && n > 0 ? n : null;
      } catch {
        durationSec = null;
      }
      let indexAtEnd = false;
      if (['.mp4', '.m4v', '.mov'].includes(extOf(absPath))) {
        try {
          indexAtEnd = !(await moovBeforeMdat(absPath));
        } catch {
          indexAtEnd = false;
        }
      }
      return { durationSec, indexAtEnd };
    },
  };
}
