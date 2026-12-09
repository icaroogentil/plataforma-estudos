import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFileResponse } from './file-response';
import { contentTypeFor, dispositionFor } from './mime';

let dir: string;
let file: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-'));
  file = path.join(dir, 'a.mp4');
  fs.writeFileSync(file, '0123456789');
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

async function text(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of body as AsyncIterable<Buffer>) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
const opts = { contentType: 'video/mp4' };

describe('buildFileResponse', () => {
  it('200 com o arquivo todo', async () => {
    const r = await buildFileResponse(undefined, file, opts);
    expect(r.status).toBe(200);
    expect(r.headers['Content-Length']).toBe(10);
    expect(r.headers['Accept-Ranges']).toBe('bytes');
    expect(r.headers['Content-Type']).toBe('video/mp4');
    expect(await text(r.body)).toBe('0123456789');
  });

  it('206 com intervalo', async () => {
    const r = await buildFileResponse('bytes=2-5', file, opts);
    expect(r.status).toBe(206);
    expect(r.headers['Content-Range']).toBe('bytes 2-5/10');
    expect(r.headers['Content-Length']).toBe(4);
    expect(await text(r.body)).toBe('2345');
  });

  it('206 com intervalo aberto e com sufixo', async () => {
    expect(await text((await buildFileResponse('bytes=7-', file, opts)).body)).toBe('789');
    expect(await text((await buildFileResponse('bytes=-4', file, opts)).body)).toBe('6789');
  });

  it('416 quando o intervalo está fora', async () => {
    const r = await buildFileResponse('bytes=50-60', file, opts);
    expect(r.status).toBe(416);
    expect(r.headers['Content-Range']).toBe('bytes */10');
  });

  it('404 quando o arquivo não existe ou é uma pasta', async () => {
    expect((await buildFileResponse(undefined, path.join(dir, 'nao.mp4'), opts)).status).toBe(404);
    expect((await buildFileResponse(undefined, dir, opts)).status).toBe(404);
  });

  it('inclui Content-Disposition quando pedido', async () => {
    const r = await buildFileResponse(undefined, file, { ...opts, disposition: 'inline' });
    expect(r.headers['Content-Disposition']).toBe('inline');
    // stream não consumido: espera fechar antes de o afterEach apagar o arquivo
    await text(r.body);
  });
});

describe('mime', () => {
  it('tipos por extensão', () => {
    expect(contentTypeFor('a.MP4')).toBe('video/mp4');
    expect(contentTypeFor('a.mp3')).toBe('audio/mpeg');
    expect(contentTypeFor('a.pdf')).toBe('application/pdf');
    expect(contentTypeFor('a.apkg')).toBe('application/octet-stream');
  });
  it('pdf e áudio abrem inline; o resto baixa', () => {
    expect(dispositionFor('Roteiro Ç.pdf', 'pdf')).toBe("inline; filename*=UTF-8''Roteiro%20%C3%87.pdf");
    expect(dispositionFor('a.mp3', 'audio').startsWith('inline;')).toBe(true);
    expect(dispositionFor("it's.zip", 'arquivo')).toBe("attachment; filename*=UTF-8''it%27s.zip");
  });
});
