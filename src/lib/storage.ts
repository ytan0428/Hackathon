
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { put, list } from "@vercel/blob";

// Local storage configuration
export const UPLOAD_DIR =
  process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");

// Keep uploads below Vercel's request size limit
export const MAX_BYTES = 4 * 1024 * 1024;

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

// Determine the active storage provider
function shouldUseBlob(): boolean {
  return (
    process.env.PHOTO_STORAGE === "blob" ||
    process.env.VERCEL === "1"
  );
}

/**
 * Public base URL of the Blob store, so reading a photo is a plain GET (free) instead of list() (metered).
 * Set BLOB_PUBLIC_BASE_URL to override; otherwise it is derived from BLOB_READ_WRITE_TOKEN.
 */
function blobBaseUrl(): string | null {
  const explicit = process.env.BLOB_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const storeId = process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3];
  return storeId ? `https://${storeId.toLowerCase()}.public.blob.vercel-storage.com` : null;
}

/** Check the real file bytes, not just the claimed MIME type. */
function sniffMime(buf: Buffer): string | null {
  if (
    buf.length > 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
      ])
    )
  ) {
    return "image/png";
  }

  if (
    buf.length > 12 &&
    buf.subarray(0, 4).toString() === "RIFF" &&
    buf.subarray(8, 12).toString() === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export class UploadError extends Error {}

export async function validateImage(
  file: File
): Promise<{ buffer: Buffer; mime: string }> {
  if (file.size > MAX_BYTES) {
    throw new UploadError("Photo is larger than 4 MB");
  }

  if (!(file.type in MIME_TO_EXT)) {
    throw new UploadError(
      "Only JPEG, PNG or WebP photos are allowed"
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buffer);

  if (!mime) {
    throw new UploadError(
      "File is not a valid JPEG, PNG or WebP image"
    );
  }

  return { buffer, mime };
}

/** Save a photo and return its unique filename. */
export async function savePhoto(
  buffer: Buffer,
  mime: string
): Promise<string> {
  const filename = `${randomUUID()}.${MIME_TO_EXT[mime]}`;

  if (shouldUseBlob()) {
    await put(`defects/${filename}`, buffer, {
      access: "public",
      addRandomSuffix: false,
      contentType: mime,
    });

    return filename;
  }

  // Local development and testing
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, filename), buffer);

  return filename;
}

const SAFE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function isSafeFilename(name: string): boolean {
  return SAFE_NAME.test(name);
}

/** Retrieve photos from Blob or local storage. */
export async function readPhoto(
  filename: string
): Promise<{ data: Buffer; mime: string } | null> {
  if (!isSafeFilename(filename)) return null;

  const mime = EXT_TO_MIME[filename.split(".").pop()!];

  try {
    if (shouldUseBlob()) {
      const pathname = `defects/${filename}`;
      const base = blobBaseUrl();
      let url: string | undefined = base ? `${base}/${pathname}` : undefined;

      if (!url) {
        // Fallback only: list() counts against Vercel's free "advanced operations" quota.
        const result = await list({ prefix: pathname, limit: 1 });
        url = result.blobs.find((item) => item.pathname === pathname)?.url;
      }
      if (!url) return null;

      const response = await fetch(url, {
        cache: "no-store",
      });

      if (!response.ok) return null;

      const data = Buffer.from(
        await response.arrayBuffer()
      );

      return { data, mime };
    }

    // Local development and testing
    const data = await readFile(
      path.join(UPLOAD_DIR, filename)
    );

    return { data, mime };
  } catch {
    console.error("Unable to retrieve defect photo.");
    return null;
  }
}
