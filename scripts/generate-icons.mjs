import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'icons');

const BG = [11, 18, 32];
const LINE = [56, 189, 248];
const DOT = [125, 211, 252];
const GLOW = [56, 189, 248];

const MARK = [
  [0.25, 0.65],
  [0.42, 0.47],
  [0.55, 0.59],
  [0.76, 0.34],
];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function roundedCoverage(x, y, size, radius) {
  if (radius <= 0) return 1;
  const half = size / 2;
  const qx = Math.abs(x - half) - (half - radius);
  const qy = Math.abs(y - half) - (half - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  const distance = outside + inside - radius;
  return clamp(0.5 - distance);
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / length);
  const x = ax + dx * t;
  const y = ay + dy * t;
  return Math.hypot(px - x, py - y);
}

function renderIcon(size, { maskable = false, rounded = true } = {}) {
  const data = Buffer.alloc(size * size * 4);
  const inset = maskable ? 0.18 : 0;
  const markScale = maskable ? 0.78 : 1;
  const stroke = Math.max(3, size * 0.058) / 2;
  const dotRadius = Math.max(3, size * 0.052);
  const radius = rounded && !maskable ? size * 0.22 : 0;
  const glowCenter = [size * 0.22, size * 0.16];
  const glowRadius = size * 0.62;

  const points = MARK.map(([x, y]) => [
    (0.5 + (x - 0.5) * markScale) * size,
    (0.5 + (y - 0.5) * markScale) * size,
  ]);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      if (!maskable && inset) {
        const edge = inset * size;
        if (x < edge || y < edge || x >= size - edge || y >= size - edge) continue;
      }
      const coverage = roundedCoverage(px, py, size, radius);
      if (coverage <= 0.001) continue;

      let r = BG[0];
      let g = BG[1];
      let b = BG[2];
      const glowDistance = Math.hypot(px - glowCenter[0], py - glowCenter[1]);
      const glow = (clamp(1 - glowDistance / glowRadius) ** 2) * 0.13;
      r += GLOW[0] * glow;
      g += GLOW[1] * glow;
      b += GLOW[2] * glow;

      let lineCoverage = 0;
      for (let index = 0; index < points.length - 1; index += 1) {
        const distance = segmentDistance(px, py, points[index][0], points[index][1], points[index + 1][0], points[index + 1][1]);
        lineCoverage = Math.max(lineCoverage, clamp(stroke + 0.6 - distance));
      }
      if (lineCoverage > 0) {
        r = r * (1 - lineCoverage) + LINE[0] * lineCoverage;
        g = g * (1 - lineCoverage) + LINE[1] * lineCoverage;
        b = b * (1 - lineCoverage) + LINE[2] * lineCoverage;
      }

      const last = points[points.length - 1];
      const dotCoverage = clamp(dotRadius + 0.6 - Math.hypot(px - last[0], py - last[1]));
      if (dotCoverage > 0) {
        r = r * (1 - dotCoverage) + DOT[0] * dotCoverage;
        g = g * (1 - dotCoverage) + DOT[1] * dotCoverage;
        b = b * (1 - dotCoverage) + DOT[2] * dotCoverage;
      }

      const offset = (y * size + x) * 4;
      data[offset] = Math.round(clamp(r, 0, 255));
      data[offset + 1] = Math.round(clamp(g, 0, 255));
      data[offset + 2] = Math.round(clamp(b, 0, 255));
      data[offset + 3] = Math.round(coverage * 255);
    }
  }
  return encodePng(size, size, data);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'icon-192.png'), renderIcon(192));
writeFileSync(join(OUT, 'icon-512.png'), renderIcon(512));
writeFileSync(join(OUT, 'icon-maskable-192.png'), renderIcon(192, { maskable: true, rounded: false }));
writeFileSync(join(OUT, 'icon-maskable-512.png'), renderIcon(512, { maskable: true, rounded: false }));
writeFileSync(join(OUT, 'apple-touch-icon.png'), renderIcon(180, { rounded: false }));

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0b1220"/>
  <path d="M16 42 27 30l8 8 13-16" fill="none" stroke="#38bdf8" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="48" cy="22" r="3.4" fill="#7dd3fc"/>
</svg>
`;
writeFileSync(join(OUT, 'favicon.svg'), favicon);

console.log('icons written to public/icons');
