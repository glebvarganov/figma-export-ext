import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const iconDir = join(root, "public", "icons");
const sizes = [16, 32, 48, 128];
const backgroundColor = hexToRgb("#004C97");
const palette = ["#f24e1e", "#ff7262", "#a259ff", "#1abcfe", "#0acf83"].map(hexToRgb);
const iconInsetRatio = 0.03;

await mkdir(iconDir, { recursive: true });

for (const size of sizes) {
  await writeFile(join(iconDir, `icon-${size}.png`), createIconPng(size));
}

console.log(`Generated ${sizes.length} extension icons.`);

function createIconPng(size) {
  const width = size;
  const height = size;
  const radius = size * 0.24;
  const inset = size * iconInsetRatio;
  const stripeTop = height - inset - Math.max(3, Math.round(size * 0.25));
  const stripeBottom = height - inset;
  const stripeLeft = inset;
  const stripeRight = width - inset;
  const pixels = Buffer.alloc((width * 4 + 1) * height);
  let offset = 0;

  for (let y = 0; y < height; y += 1) {
    pixels[offset] = 0;
    offset += 1;

    for (let x = 0; x < width; x += 1) {
      const inside = roundedRectContains(x + 0.5, y + 0.5, width, height, radius);
      const arrow = arrowContains(x + 0.5, y + 0.5, size);
      const stripeColor = getStripeColor(x + 0.5, y + 0.5, stripeLeft, stripeTop, stripeRight, stripeBottom);
      const shine = Math.max(0, 1 - (x + y) / (size * 1.6));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (inside) {
        r = Math.round(backgroundColor.r + shine * 10);
        g = Math.round(backgroundColor.g + shine * 22);
        b = Math.round(backgroundColor.b + shine * 26);
        a = 255;
      }

      if (inside && stripeColor) {
        r = stripeColor.r;
        g = stripeColor.g;
        b = stripeColor.b;
        a = 255;
      }

      if (arrow) {
        r = 255;
        g = 255;
        b = 255;
        a = 255;
      }

      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
      pixels[offset + 3] = a;
      offset += 4;
    }
  }

  const png = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", createIhdr(width, height)),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0))
  ];

  return Buffer.concat(png);
}

function roundedRectContains(x, y, width, height, radius) {
  const inset = width * iconInsetRatio;
  const left = inset;
  const top = inset;
  const right = width - inset;
  const bottom = height - inset;
  const cx = Math.max(left + radius, Math.min(x, right - radius));
  const cy = Math.max(top + radius, Math.min(y, bottom - radius));
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function arrowContains(x, y, size) {
  const stroke = Math.max(1.7, size * 0.1);
  const center = size / 2;
  const top = size * 0.18;
  const shaftBottom = size * 0.5;
  const head = size * 0.18;

  const shaft = Math.abs(x - center) <= stroke / 2 && y >= top && y <= shaftBottom;
  const leftHead = distanceToSegment(x, y, center, shaftBottom, center - head, shaftBottom - head) <= stroke / 2;
  const rightHead = distanceToSegment(x, y, center, shaftBottom, center + head, shaftBottom - head) <= stroke / 2;

  return shaft || leftHead || rightHead;
}

function getStripeColor(x, y, left, top, right, bottom) {
  if (x < left || x >= right || y < top || y >= bottom) {
    return null;
  }

  const stripeWidth = right - left;
  const index = Math.min(palette.length - 1, Math.floor(((x - left) / stripeWidth) * palette.length));
  return palette[index];
}

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return Math.hypot(px - x, py - y);
}

function createIhdr(width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return ihdr;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
