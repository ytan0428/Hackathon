
import { db } from "@/lib/db";
import { generateInspectionPdf } from "@/lib/pdf";
import {
  handleError,
  jsonError,
} from "@/lib/http";
import { getRequestUser } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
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
            { id: "asc" },
          ],
        },
      },
    });

    if (!inspection) {
      return jsonError("Inspection not found", 404);
    }

    const bytes = await generateInspectionPdf(
      inspection
    );

    const filename = `bAIkilah-${id.replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    )}.pdf`;

    return new Response(
      new Uint8Array(bytes),
      {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition":
            `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (error) {
    return handleError(error);
  }
}
