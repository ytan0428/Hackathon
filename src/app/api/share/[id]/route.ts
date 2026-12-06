import { db } from "@/lib/db";
import { handleError, jsonError } from "@/lib/http";
import { verifyShareToken } from "@/lib/share-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: token } = await params;
    const inspectionId = verifyShareToken(token);

    if (!inspectionId) {
      return jsonError("Invalid or expired link", 404);
    }

    const inspection = await db.inspection.findFirst({
      where: {
        id: inspectionId,
        userId: { not: null },
      },
      select: {
        id: true,
        propertyName: true,
        address: true,
        createdAt: true,
        defects: {
          orderBy: [
            { room: "asc" },
            { createdAt: "asc" },
          ],
        },
      },
    });

    if (!inspection) {
      return jsonError("Inspection not found", 404);
    }

    return Response.json(inspection, {
      headers: responseHeaders,
    });
  } catch (err) {
    return handleError(err);
  }
}
