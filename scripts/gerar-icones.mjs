// Gera os ícones PWA (PNG) em Node puro. Uso: node scripts/gerar-icones.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ACCENT = [0x1e, 0x6b, 0x4e]; // --accent (tema claro)
const PAPER = [0xff, 0xfd, 0xf9]; // --on-accent / --surface
const SS = 4; // supersampling SSxSS

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
export function encodePng(w, h, rgba, withAlpha) {
  const ch = withAlpha ? 4 : 3;
  const raw = Buffer.alloc((w * ch + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * ch + 1)] = 0; // filtro 0
    for (let x = 0; x < w; x++)
      for (let c = 0; c < ch; c++) raw[y * (w * ch + 1) + 1 + x * ch + c] = rgba[(y * w + x) * 4 + c];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = withAlpha ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Livro aberto: duas páginas em coordenadas relativas (-0.5..0.5 de largura do glifo)
const PAGE_L = [[-0.5, -0.28], [-0.045, -0.16], [-0.045, 0.36], [-0.5, 0.24]];
const PAGE_R = PAGE_L.map(([x, y]) => [-x, y]);
const inPoly = (poly, x, y) => {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
};
const inRoundRect = (x, y, s, r) => {
  const dx = Math.max(r - x, 0, x - (s - r)), dy = Math.max(r - y, 0, y - (s - r));
  return x >= 0 && y >= 0 && x <= s && y <= s && dx * dx + dy * dy <= r * r;
};

// glyphScale: largura do glifo como fração do lado; rounded: cantos arredondados/transparentes
function render(size, { glyphScale, rounded }) {
  const px = Buffer.alloc(size * size * 4);
  const gw = glyphScale * size, cx = size / 2, cy = size / 2 - 0.02 * gw;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let a = 0, g = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS, fy = y + (sy + 0.5) / SS;
          if (rounded && !inRoundRect(fx, fy, size, size * 0.22)) continue;
          a++;
          const u = (fx - cx) / gw, v = (fy - cy) / gw;
          if (inPoly(PAGE_L, u, v) || inPoly(PAGE_R, u, v)) g++;
        }
      const n = SS * SS, i = (y * size + x) * 4;
      const t = a ? g / a : 0;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(ACCENT[c] * (1 - t) + PAPER[c] * t);
      px[i + 3] = Math.round((a / n) * 255);
    }
  return px;
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });
const jobs = [
  ['icon-192.png', 192, { glyphScale: 0.56, rounded: true }, true],
  ['icon-512.png', 512, { glyphScale: 0.56, rounded: true }, true],
  // maskable: fundo cheio; glifo dentro da zona segura (círculo de 80% => largura < ~0.5)
  ['icon-maskable-512.png', 512, { glyphScale: 0.46, rounded: false }, false],
  ['apple-touch-icon.png', 180, { glyphScale: 0.56, rounded: false }, false],
];
for (const [name, size, opts, alpha] of jobs) {
  fs.writeFileSync(path.join(out, name), encodePng(size, size, render(size, opts), alpha));
  console.log('gerado', name);
}
