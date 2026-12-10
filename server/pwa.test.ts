import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { openDb } from './store/db';
import { ScanService } from './scan/service';

const pub = path.resolve(__dirname, '..', 'web', 'public');
const manifest = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8'));
const html = fs.readFileSync(path.resolve(__dirname, '..', 'web', 'index.html'), 'utf8');

const pngSize = (file: string) => {
  const b = fs.readFileSync(file);
  expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(b.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe('PWA', () => {
  it('manifesto tem os campos exigidos', () => {
    expect(manifest.name).toBe('Estudos');
    expect(manifest.short_name).toBe('Estudos');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.lang).toBe('pt-BR');
    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('cores do manifesto coincidem com o tema claro dos tokens', () => {
    const tokens = fs.readFileSync(path.resolve(__dirname, '..', 'web', 'src', 'styles', 'tokens.css'), 'utf8');
    const bg = /--bg:\s*(#[0-9a-fA-F]{6})/.exec(tokens)![1];
    expect(manifest.theme_color.toLowerCase()).toBe(bg.toLowerCase());
    expect(manifest.background_color.toLowerCase()).toBe(bg.toLowerCase());
  });

  it('ícones existem com as dimensões declaradas e incluem any e maskable', () => {
    const purposes = new Set<string>();
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png');
      const [dw, dh] = icon.sizes.split('x').map(Number);
      const { w, h } = pngSize(path.join(pub, icon.src));
      expect([w, h]).toEqual([dw, dh]);
      purposes.add(`${icon.purpose}:${dw}`);
    }
    expect(purposes).toEqual(new Set(['any:192', 'any:512', 'maskable:512']));
  });

  it('apple-touch-icon é 180x180 e o index.html referencia manifesto e ícones', () => {
    expect(pngSize(path.join(pub, 'icons', 'apple-touch-icon.png'))).toEqual({ w: 180, h: 180 });
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"');
    expect(html).toContain('name="apple-mobile-web-app-capable"');
    expect(html).toContain('name="mobile-web-app-capable"');
    expect(html).toContain('name="theme-color"');
    for (const m of html.matchAll(/href="(\/[^"]+\.(?:png|webmanifest))"/g)) {
      expect(fs.existsSync(path.join(pub, m[1]))).toBe(true);
    }
  });
});

describe('PWA servido pelo Fastify', () => {
  let app: FastifyInstance;
  let dist: string;
  beforeAll(async () => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-'));
    fs.cpSync(pub, dist, { recursive: true });
    fs.writeFileSync(path.join(dist, 'index.html'), html);
    const db = openDb(':memory:');
    const scan = new ScanService({ root: dist, db, probe: { probe: async () => ({ durationSec: 1, indexAtEnd: false }) } });
    app = await buildApp({ db, scan, coursesRoot: dist, webDist: dist });
  });
  afterAll(async () => {
    await app.close();
    fs.rmSync(dist, { recursive: true, force: true });
  });

  it('serve o manifesto com content-type adequado', async () => {
    const res = await app.inject({ url: '/manifest.webmanifest' });
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['content-type'])).toMatch(/manifest\+json|json/);
    expect(res.json().display).toBe('standalone');
  });

  it('serve os ícones como image/png', async () => {
    const res = await app.inject({ url: '/icons/icon-512.png' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
  });
});
