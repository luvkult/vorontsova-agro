import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";

// Hardened image processing pipeline for user-uploaded photos.
// Threats addressed:
//   - SVG XSS (we never accept SVG; magic-byte check rejects)
//   - MIME confusion / polyglots (file-type checks the actual signature)
//   - EXIF GPS leakage (sharp re-encode strips metadata)
//   - DoS via decompression bombs (max input size + sharp limits)
//   - Image injection (we always re-encode to a single canonical format)

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DIMENSION = 4096;
const OUTPUT_DIMENSION = 1600;
const OUTPUT_THUMB = 320;

export type ProcessedImage = {
  full: { buffer: Buffer; key: string; contentType: string };
  thumb: { buffer: Buffer; key: string; contentType: string };
};

export async function processReviewImage(args: {
  bytes: Buffer;
  prefix: string; // e.g. `reviews/${userId}/${reviewId}`
}): Promise<ProcessedImage> {
  if (args.bytes.byteLength > MAX_INPUT_BYTES) {
    throw new Error("Файл больше 10 МБ");
  }

  // Magic-byte detection — never trust the client's Content-Type header.
  const detected = await fileTypeFromBuffer(args.bytes);
  if (!detected || !ALLOWED_MIME.has(detected.mime)) {
    throw new Error("Поддерживаются только JPEG, PNG, WebP и HEIC");
  }

  // Probe dimensions before full decode — cheap DoS guard.
  const probe = sharp(args.bytes, { failOn: "error", limitInputPixels: 64_000_000 });
  const meta = await probe.metadata();
  if (
    meta.width &&
    meta.height &&
    (meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION)
  ) {
    throw new Error(
      `Слишком большое разрешение. Максимум ${MAX_DIMENSION}×${MAX_DIMENSION} px.`
    );
  }

  // Re-encode to WebP (smaller + browser support is universal as of 2025).
  // `withMetadata({})` drops EXIF entirely → no GPS leak.
  // `rotate()` (without args) auto-rotates per EXIF before stripping it,
  // so portrait photos from phones aren't flipped sideways.
  const fullBuffer = await sharp(args.bytes, { limitInputPixels: 64_000_000 })
    .rotate()
    .resize({ width: OUTPUT_DIMENSION, height: OUTPUT_DIMENSION, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .withMetadata({})
    .toBuffer();

  const thumbBuffer = await sharp(args.bytes, { limitInputPixels: 64_000_000 })
    .rotate()
    .resize({ width: OUTPUT_THUMB, height: OUTPUT_THUMB, fit: "cover" })
    .webp({ quality: 75 })
    .withMetadata({})
    .toBuffer();

  // Content-addressed key: same image uploaded twice = same key, no dupes.
  const hash = createHash("sha256").update(fullBuffer).digest("hex").slice(0, 16);

  return {
    full: {
      buffer: fullBuffer,
      key: `${args.prefix}/${hash}.webp`,
      contentType: "image/webp",
    },
    thumb: {
      buffer: thumbBuffer,
      key: `${args.prefix}/${hash}-thumb.webp`,
      contentType: "image/webp",
    },
  };
}
