// Astral Age Sprint: One Minute of Star Magic — sheet hand-in.
// Copies the 8-still sheet (keyframes.jpg) built from video.mp4 to
// entry.png inside the output directory make.fun provides, and prints
// the output path. The video itself was made before entry by
// make-video.sh: six original generated clips stitched with ffmpeg
// plus an original synth pad from ffmpeg's own sine sources.

import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// The sheet, its caps and the output name live in one config object,
// so the hand-in, its size limits and the target file are easy to
// audit together.
const sheetHandoff = {
  sheetName: "keyframes.jpg",
  entryName: "entry.png",
  maxBytes: 1048576,
  maxWidth: 1024,
  maxHeight: 1024,
};

function readU16BE(buf: Buffer, off: number): number {
  return (buf[off] << 8) | buf[off + 1];
}

// Finds width/height in a JPEG by walking its markers to the first
// start-of-frame segment; returns null for anything that is not a JPEG.
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let pos = 2;
  while (pos + 9 < buf.length) {
    if (buf[pos] !== 0xff) return null;
    const marker = buf[pos + 1];
    if (marker === 0xd9 || marker === 0xda) return null;
    const len = readU16BE(buf, pos + 2);
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return { height: readU16BE(buf, pos + 5), width: readU16BE(buf, pos + 7) };
    }
    pos += 2 + len;
  }
  return null;
}

// Reads width/height from a PNG's IHDR chunk; null if not a PNG.
function pngSize(buf: Buffer): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || !sig.every((b, i) => buf[i] === b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// A valid sheet is a real JPEG or PNG, under the byte cap, and within
// the gate's width/height caps.
async function validate(sheetPath: string): Promise<void> {
  const info = await stat(sheetPath);
  if (info.size > sheetHandoff.maxBytes) {
    throw new Error(`Sheet is ${info.size} bytes, over the 1 MiB cap`);
  }
  const bytes = await readFile(sheetPath);
  const size = jpegSize(bytes) ?? pngSize(bytes);
  // A sheet the gate cannot read is a video nobody ever judges.
  if (size === null) {
    throw new Error("Sheet is neither a JPEG nor a PNG");
  }
  if (size.width > sheetHandoff.maxWidth || size.height > sheetHandoff.maxHeight) {
    throw new Error(`Sheet is ${size.width}x${size.height}, over the 1024x1024 cap`);
  }
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const sheetPath = join(here, sheetHandoff.sheetName);
  await validate(sheetPath);
  const outDir =
    process.env.MAKEFUN_OUTPUT_DIR ??
    process.env.OUTPUT_DIR ??
    "/output";
  await mkdir(outDir, { recursive: true });
  const outPath = join(outDir, sheetHandoff.entryName);
  await copyFile(sheetPath, outPath);
  console.log(outPath);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
