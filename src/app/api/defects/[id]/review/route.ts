import { z } from "zod";
import { db } from "@/lib/db";
import { getRequestUser, isSameOrigin } from "@/lib/authorization";
import { handleError, jsonError } from "@/lib/http";

export const runtime = "nodejs";

const Review = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

/**
 * The owner decides on a contractor's after-photo.
 * approve -> fixed. reject -> back to open with a note, and the contractor has to redo it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return jsonError("Unauthorized", 401);
    if (!isSameOrigin(request)) return jsonError("Forbidden origin", 403);

    const { id } = await params;
    const { decision, note } = Review.parse(await request.json());

    const where = { id, status: "pending_review", inspection: { userId: user.id } };
    const result = await db.defect.updateMany({
      where,
      data:
        decision === "approve"
          ? { status: "fixed", reviewNote: null }
          : {
              status: "open",
              reviewNote: note || "The repair was not accepted. Please fix it again.",
              afterPhoto: null,
              aiVerdict: null,
              aiNote: null,
              afterSubmittedAt: null,
            },
    });
    if (result.count === 0) return jsonError("Nothing waiting for review on this defect.", 409);

    return Response.json(await db.defect.findUnique({ where: { id } }), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return handleError(err);
  }
}
