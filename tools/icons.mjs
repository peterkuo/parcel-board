// Original icon for ParcelBoard: parcel box + redaction mosaic + signal lamp.
import { deflateSync, crc32 } from 'node:zlib';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}
function mix(c1, c2, t) {
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * t),
    Math.round(c1[1] + (c2[1] - c1[1]) * t),
    Math.round(c1[2] + (c2[2] - c1[2]) * t)
  ];
}
function inRoundedRect(x, y, rx, ry, rw, rh, r) {
  const cx = Math.max(rx + r, Math.min(x, rx + rw - r));
  const cy = Math.max(ry + r, Math.min(y, ry + rh - r));
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const bg = [0x25, 0x53, 0x47];      // deep pine green
const bgDeep = [0x1c, 0x40, 0x37];  // subtle vertical gradient
const cream = [0xf4, 0xf1, 0xea];   // muji paper
const kraft = [0xc9, 0x97, 0x61];   // cardboard box
const kraftDark = [0xa6, 0x6c, 0x38];
const tape = [0xe8, 0xd8, 0xb8];
const greenLamp = [0x3d, 0xa8, 0x70];
const amberLamp = [0xe3, 0xa3, 0x2b];
const redLamp = [0xd6, 0x54, 0x45];

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const out = `icons/app-${n}.png`;
  if (existsSync(out) && !process.argv.includes('--force')) continue;
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const ny = (y + 0.5) / n;
    const rowBg = mix(bg, bgDeep, ny);
    data[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      let col = rowBg;

      // Subtle scan frame corners in warm cream
      const inOuter = nx > 0.14 && nx < 0.86 && ny > 0.14 && ny < 0.86;
      const inInner = nx > 0.19 && nx < 0.81 && ny > 0.19 && ny < 0.81;
      const nearCorner = (nx < 0.31 || nx > 0.69) && (ny < 0.31 || ny > 0.69);
      if (inOuter && !inInner && nearCorner) col = cream;

      // Parcel box body
      if (inRoundedRect(nx, ny, 0.23, 0.30, 0.54, 0.45, 0.06)) {
        col = ny < 0.43 ? kraft : mix(kraft, kraftDark, (ny - 0.43) * 0.55);
        // Box top flap seam
        if (Math.abs(ny - 0.43) < 0.012) col = kraftDark;
        // Center kraft tape
        if (nx > 0.45 && nx < 0.55 && ny < 0.49) col = tape;
        // Shipping label with mosaic blocks (privacy metaphor)
        if (inRoundedRect(nx, ny, 0.30, 0.50, 0.27, 0.19, 0.02)) {
          col = cream;
          if (nx > 0.33 && nx < 0.54 && ny > 0.53 && ny < 0.60) {
            const gx = Math.floor((nx - 0.33) / 0.035);
            const gy = Math.floor((ny - 0.53) / 0.035);
            col = (gx + gy) % 2 === 0 ? [0x3c, 0x4b, 0x46] : [0x8b, 0x99, 0x91];
          }
          // Tiny barcode stripes
          if (nx > 0.33 && nx < 0.54 && ny > 0.625 && ny < 0.665) {
            const bx = Math.floor((nx - 0.33) * 95);
            if ([0, 1, 3, 5, 6, 9, 10, 13, 15, 16, 18].includes(bx)) col = [0x26, 0x31, 0x2d];
          }
        }
        // Three vertical signal lamps on right side of box
        const lamps = [[0.665, 0.53, redLamp], [0.665, 0.60, amberLamp], [0.665, 0.67, greenLamp]];
        for (const [lx, ly, lc] of lamps) {
          const d = Math.hypot(nx - lx, ny - ly);
          if (d < 0.032) col = cream;
          if (d < 0.024) col = lc;
        }
      }

      const off = y * (n * 3 + 1) + 1 + x * 3;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(out, png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
