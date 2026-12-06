import { db } from "@/lib/db";
import { handleError, jsonError } from "@/lib/http";
import { readPhoto } from "@/lib/storage";
import { verifyShareToken } from "@/lib/share-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: {
    params: Promise<{
      id: string;
      filename: string;
    }>;
  }
) {
  try {
    const { id: token, filename } = await params;
    const inspectionId = verifyShareToken(token);

    if (!inspectionId) {
      return jsonError("Invalid or expired link", 404);
    }

    const defect = await db.defect.findFirst({
      where: {
        inspectionId,
        OR: [{ photo: filename }, { afterPhoto: filename }],
        inspection: {
          userId: { not: null },
        },
      },
      select: { id: true },
    });

    if (!defect) {
      return jsonError("Photo not found", 404);
    }

    const photo = await readPhoto(filename);

    if (!photo) {
      return jsonError("Photo not found", 404);
    }

    return new Response(
      new Uint8Array(photo.data),
      {
        headers: {
          "Content-Type": photo.mime,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        },
      }
    );
  } catch (err) {
    return handleError(err);
  }
}
