import { db } from "@/lib/db";
import {
  handleError,
  isNotFound,
  jsonError,
} from "@/lib/http";
import { DefectPatch } from "@/lib/validation";
import {
  getRequestUser,
  isSameOrigin,
} from "@/lib/authorization";

export const runtime = "nodejs";

export async function PATCH(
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

    const data = DefectPatch.parse(
      await request.json()
    );

    const defect = await db.defect.update({
      where: {
        id,
        inspection: {
          userId: user.id,
        },
      },
      // Reopening wipes the old proof so the contractor starts clean.
      data:
        data.status === "open"
          ? { ...data, afterPhoto: null, aiVerdict: null, aiNote: null, afterSubmittedAt: null }
          : data,
    });

    return Response.json(defect, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (isNotFound(err)) {
      return jsonError("Defect not found", 404);
    }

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

    await db.defect.delete({
      where: {
        id,
        inspection: {
          userId: user.id,
        },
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
      return jsonError("Defect not found", 404);
    }

    return handleError(err);
  }
}
