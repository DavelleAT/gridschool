// Draws the paper grain once into public/grain.png: a 160px tile of gray noise, the same recipe as the Alive
// direction's mock (direction/js/main.js), with a fixed seed so the file never changes between runs.
// The page lays it over the background at a few percent (base.css, body::before). Run: node scripts/grain.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const N = 160;
let seed = 20261212;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const raw = Buffer.alloc((N + 1) * N);
for (let y = 0; y < N; y++) {
  raw[y * (N + 1)] = 0; // filter: none
  for (let x = 0; x < N; x++) {
    const v = 128 + (rand() - 0.5) * 255 * (rand() < 0.12 ? 1 : 0.45);
    raw[y * (N + 1) + 1 + x] = Math.max(0, Math.min(255, Math.round(v)));
  }
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0);
ihdr.writeUInt32BE(N, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 0; // grayscale
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(new URL('../public/grain.png', import.meta.url), png);
console.log(`public/grain.png: ${String(png.length)} bytes`);
