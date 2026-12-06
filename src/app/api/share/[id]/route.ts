import { db } from "@/lib/db";
import { z } from "zod";
import { handleError, jsonError } from "@/lib/http";
import { verifyShareToken } from "@/lib/share-token";
import { isSameOrigin } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

const StatusInput = z.object({
  defectId: z.string().min(1).max(100),
  status: z.enum(["open", "fixed"]),
}).strict();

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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSameOrigin(request)) {
      return jsonError("Forbidden origin", 403);
    }

    const { id: token } = await params;
    const inspectionId = verifyShareToken(token);

    if (!inspectionId) {
      return jsonError("Invalid or expired link", 404);
    }

    const { defectId, status } = StatusInput.parse(
      await request.json()
    );

    const result = await db.defect.updateMany({
      where: {
        id: defectId,
        inspectionId,
        inspection: {
          userId: { not: null },
        },
      },
      data: {
        status,
      },
    });

    if (result.count === 0) {
      return jsonError("Defect not found", 404);
    }

    return Response.json(
      { ok: true },
      { headers: responseHeaders }
    );
  } catch (err) {
    return handleError(err);
  }
}
