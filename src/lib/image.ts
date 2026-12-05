
const MAX_EDGE = 1600;
const MAX_BYTES = 4 * 1024 * 1024;

const ALLOWED = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function isAcceptable(file: File): boolean {
  return (
    ALLOWED.includes(file.type) &&
    file.size <= MAX_BYTES
  );
}

export async function prepareImage(
  file: File
): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });

    try {
      const scale = Math.min(
        1,
        MAX_EDGE / Math.max(bitmap.width, bitmap.height)
      );

      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement("canvas");

      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");

      if (ctx) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);

        for (const quality of [0.85, 0.7, 0.55, 0.4]) {
          const blob = await new Promise<Blob | null>(
            (resolve) =>
              canvas.toBlob(resolve, "image/jpeg", quality)
          );

          if (blob && blob.size <= MAX_BYTES) {
            if (
              blob.size >= file.size &&
              isAcceptable(file)
            ) {
              return file;
            }

            const base =
              file.name.replace(/\.[^.]+$/, "") || "photo";

            return new File([blob], `${base}.jpg`, {
              type: "image/jpeg",
            });
          }
        }
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Only return the original if it meets upload requirements.
  }

  if (isAcceptable(file)) {
    return file;
  }

  throw new Error(
    "Unable to prepare photo. Please select a JPEG, PNG or WebP image below 4 MB."
  );
}
