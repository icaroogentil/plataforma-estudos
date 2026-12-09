import fs from 'node:fs';
import { parseRange } from './range';

export interface FileResponse {
  status: number;
  headers: Record<string, string | number>;
  body?: fs.ReadStream | { error: string };
}

export async function buildFileResponse(
  rangeHeader: string | undefined,
  absPath: string,
  opts: { contentType: string; disposition?: string },
): Promise<FileResponse> {
  let size: number;
  try {
    const stat = await fs.promises.stat(absPath);
    if (!stat.isFile()) throw new Error('não é arquivo');
    size = stat.size;
  } catch {
    return { status: 404, headers: {}, body: { error: 'arquivo não encontrado' } };
  }

  const headers: Record<string, string | number> = {
    'Accept-Ranges': 'bytes',
    'Content-Type': opts.contentType,
  };
  if (opts.disposition) headers['Content-Disposition'] = opts.disposition;

  const range = parseRange(rangeHeader, size);
  if (range.kind === 'invalid') {
    return { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } };
  }
  if (range.kind === 'partial') {
    return {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': range.end - range.start + 1,
      },
      body: fs.createReadStream(absPath, { start: range.start, end: range.end }),
    };
  }
  return { status: 200, headers: { ...headers, 'Content-Length': size }, body: fs.createReadStream(absPath) };
}
