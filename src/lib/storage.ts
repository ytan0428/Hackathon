import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
export const MAX_BYTES = 8 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Check the real file bytes, not just the claimed MIME type. */
function sniffMime(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP")
    return "image/webp";
  return null;
}

export class UploadError extends Error {}

export async function validateImage(file: File): Promise<{ buffer: Buffer; mime: string }> {
  if (file.size > MAX_BYTES) throw new UploadError("Photo is larger than 8 MB");
  if (!(file.type in MIME_TO_EXT)) throw new UploadError("Only JPEG, PNG or WebP photos are allowed");
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buffer);
  if (!mime) throw new UploadError("File is not a valid JPEG, PNG or WebP image");
  return { buffer, mime };
}

/** Saves under a random name and returns that filename. */
export async function savePhoto(buffer: Buffer, mime: string): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const filename = `${randomUUID()}.${MIME_TO_EXT[mime]}`;
  await writeFile(path.join(UPLOAD_DIR, filename), buffer);
  return filename;
}

const SAFE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function isSafeFilename(name: string): boolean {
  return SAFE_NAME.test(name);
}

export async function readPhoto(filename: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!isSafeFilename(filename)) return null;
  try {
    const data = await readFile(path.join(UPLOAD_DIR, filename));
    return { data, mime: EXT_TO_MIME[filename.split(".").pop()!] };
  } catch {
    return null;
  }
}
