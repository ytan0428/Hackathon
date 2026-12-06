import { db } from "@/lib/db";
import { handleError, jsonError } from "@/lib/http";
import {
  getRequestUser,
  isSameOrigin,
} from "@/lib/authorization";
import { createShareToken } from "@/lib/share-token";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return jsonError("Unauthorized", 401);
    }

    if (!isSameOrigin(request)) {
      return jsonError("Forbidden origin", 403);
    }

    const { id } = await params;

    const inspection = await db.inspection.findUnique({
      where: {
        id,
        userId: user.id,
      },
      select: {
        id: true,
      },
    });

    if (!inspection) {
      return jsonError("Inspection not found", 404);
    }

    const token = createShareToken(inspection.id);

    return Response.json(
      { token },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (err) {
    return handleError(err);
  }
}
