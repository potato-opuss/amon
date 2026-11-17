import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'icons');

const BG = [7, 11, 20];
const EYE = [56, 189, 248];
const DOT = [186, 230, 253];
const GLOW = [56, 189, 248];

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
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function cubicPoint(t, a, b, c, d) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

function cubicCurve(from, c1, c2, to, steps = 40) {
  const points = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    points.push([
      cubicPoint(t, from[0], c1[0], c2[0], to[0]),
      cubicPoint(t, from[1], c1[1], c2[1], to[1]),
    ]);
  }
  return points;
}

// Almond eye: two mirrored cubic curves meeting at the corners.
const EYE_POINTS = [
  ...cubicCurve([4.5, 32], [14, 18], [22, 11], [32, 11]),
  ...cubicCurve([32, 11], [42, 11], [50, 18], [59.5, 32]),
  ...cubicCurve([59.5, 32], [50, 46], [42, 53], [32, 53]),
  ...cubicCurve([32, 53], [22, 53], [14, 46], [4.5, 32]),
];

const TREND = [
  [28.6, 34.3, 31.6, 31.3],
  [31.6, 31.3, 33.8, 33.5],
  [33.8, 33.5, 38, 28.5],
];

function renderIcon(size, { maskable = false, rounded = true } = {}) {
  const data = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.72 : 1;
  const radius = rounded && !maskable ? size * 0.22 : 0;
  const aa = 64 / size;
  const glowCenter = [18, 12];
  const glowRadius = 44;
  const map = ([x, y]) => [
    32 + (x - 32) * scale,
    32 + (y - 32) * scale,
  ];
  const eyePoints = EYE_POINTS.map(map);
  const irisCenter = map([32, 32]);
  const irisRadius = 13 * scale;
  const irisHalf = 1.5 * scale;
  const pupilRadius = 6.6 * scale;
  const trend = TREND.map(([ax, ay, bx, by]) => [...map([ax, ay]), ...map([bx, by])]);
  const shine = map([28.1, 28.1]);
  const shineRadius = 1.7 * scale;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const coverage = roundedCoverage(px, py, size, radius);
      if (coverage <= 0.001) continue;
      const u = (px / size) * 64;
      const v = (py / size) * 64;

      let r = BG[0];
      let g = BG[1];
      let b = BG[2];
      const glow = (clamp(1 - Math.hypot(u - glowCenter[0], v - glowCenter[1]) / glowRadius) ** 2) * 0.14;
      r += GLOW[0] * glow;
      g += GLOW[1] * glow;
      b += GLOW[2] * glow;

      const paint = (cover, color) => {
        if (cover <= 0) return;
        r = r * (1 - cover) + color[0] * cover;
        g = g * (1 - cover) + color[1] * cover;
        b = b * (1 - cover) + color[2] * cover;
      };

      // Eye outline.
      let outline = 0;
      for (let index = 0; index < eyePoints.length - 1; index += 1) {
        const [ax, ay] = eyePoints[index];
        const [bx, by] = eyePoints[index + 1];
        outline = Math.max(outline, clamp(1.5 + aa - segmentDistance(u, v, ax, ay, bx, by)));
      }
      paint(outline, EYE);

      // Iris ring.
      const irisDistance = Math.hypot(u - irisCenter[0], v - irisCenter[1]);
      paint(clamp(irisHalf + aa - Math.abs(irisDistance - irisRadius)), EYE);

      // Pupil.
      paint(clamp(pupilRadius + aa - irisDistance), EYE);

      // Trend tick and highlight sit on top of the pupil.
      let tick = 0;
      for (const [ax, ay, bx, by] of trend) {
        tick = Math.max(tick, clamp(0.85 + aa - segmentDistance(u, v, ax, ay, bx, by)));
      }
      paint(tick, BG);
      paint(clamp(shineRadius + aa - Math.hypot(u - shine[0], v - shine[1])), DOT);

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
  <rect width="64" height="64" rx="14" fill="#070b14"/>
  <path d="M4.5 32C12.5 17.5 21.5 11 32 11s19.5 6.5 27.5 21C51.5 46.5 42.5 53 32 53S12.5 46.5 4.5 32Z" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="32" cy="32" r="13" fill="none" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="32" cy="32" r="6.6" fill="#38bdf8"/>
  <path d="m28.6 34.3 3-3 2.2 2.2 4.2-5" fill="none" stroke="#070b14" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="28.1" cy="28.1" r="1.7" fill="#bae6fd"/>
</svg>
`;
writeFileSync(join(OUT, 'favicon.svg'), favicon);

console.log('icons written to public/icons');
