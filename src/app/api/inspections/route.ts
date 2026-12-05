
import { db } from "@/lib/db";
import { handleError, jsonError } from "@/lib/http";
import { InspectionInput } from "@/lib/validation";
import {
  getRequestUser,
  isSameOrigin,
} from "@/lib/authorization";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return jsonError("Unauthorized", 401);
    }

    const inspections = await db.inspection.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        defects: {
          select: {
            severity: true,
            status: true,
          },
        },
      },
    });

    return Response.json(
      inspections.map(({ defects, ...i }) => ({
        ...i,
        counts: {
          total: defects.length,
          open: defects.filter(
            (d) => d.status === "open"
          ).length,
          high: defects.filter(
            (d) => d.severity === "high"
          ).length,
          medium: defects.filter(
            (d) => d.severity === "medium"
          ).length,
          low: defects.filter(
            (d) => d.severity === "low"
          ).length,
        },
      })),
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

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return jsonError("Unauthorized", 401);
    }

    if (!isSameOrigin(request)) {
      return jsonError("Forbidden origin", 403);
    }

    const { defects, ...data } =
      InspectionInput.parse(await request.json());

    const inspection = await db.inspection.create({
      data: {
        ...data,
        userId: user.id,
        defects: {
          create: defects,
        },
      },
      include: {
        defects: true,
      },
    });

    return Response.json(inspection, {
      status: 201,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
