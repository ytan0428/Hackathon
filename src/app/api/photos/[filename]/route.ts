import { jsonError } from "@/lib/http";
import { readPhoto } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const photo = await readPhoto(filename); // rejects anything that isn't a UUID filename
  if (!photo) return jsonError("Photo not found", 404);
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=3600" },
  });
}
