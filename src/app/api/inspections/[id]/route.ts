import { db } from "@/lib/db";
import {
  handleError,
  isNotFound,
  jsonError,
} from "@/lib/http";
import {
  getRequestUser,
  isSameOrigin,
} from "@/lib/authorization";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return jsonError("Unauthorized", 401);
    }

    const { id } = await params;

    const inspection = await db.inspection.findUnique({
      where: {
        id,
        userId: user.id,
      },
      include: {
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
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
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

    await db.inspection.delete({
      where: {
        id,
        userId: user.id,
      },
    });

    return Response.json(
      { ok: true },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (err) {
    if (isNotFound(err)) {
      return jsonError("Inspection not found", 404);
    }

    return handleError(err);
  }
}
