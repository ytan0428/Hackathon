
import { db } from "@/lib/db";
import {
  handleError,
  isNotFound,
  jsonError,
} from "@/lib/http";
import { DefectInput } from "@/lib/validation";
import {
  getRequestUser,
  isSameOrigin,
} from "@/lib/authorization";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: {
    params: Promise<{ id: string }>;
  }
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

    const data = DefectInput.parse(
      await request.json()
    );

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

    const defect = await db.defect.create({
      data: {
        ...data,
        inspection: {
          connect: {
            id,
            userId: user.id,
          },
        },
      },
    });

    return Response.json(defect, {
      status: 201,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (isNotFound(err)) {
      return jsonError("Inspection not found", 404);
    }

    return handleError(err);
  }
}
