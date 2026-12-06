import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Resolved against the repo root rather than import.meta.url, because Next
// bundles this file into .next/ where the relative path no longer holds.
const here = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const PUB = existsSync(here) ? here : join(process.cwd(), "public");
const cache = new Map();

/** Real pixel size of a PNG or WebP, read straight from the file header. */
function read(src) {
  const b = readFileSync(join(PUB, src.replace(/^\//, "")));

  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  }
  if (b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP") {
    const fourcc = b.slice(12, 16).toString();
    if (fourcc === "VP8 ") {
      return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    }
    if (fourcc === "VP8L") {
      const n = b.readUInt32LE(21);
      return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 };
    }
    if (fourcc === "VP8X") {
      const u24 = (o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
      return { w: u24(24) + 1, h: u24(27) + 1 };
    }
  }
  throw new Error(`Cannot read image dimensions: ${src}`);
}

export function dims(src) {
  if (!cache.has(src)) cache.set(src, read(src));
  return cache.get(src);
}

/** Emits width="..." height="..." that always match the file on disk. */
export function imgAttrs(src) {
  const { w, h } = dims(src);
  return `width="${w}" height="${h}"`;
}
