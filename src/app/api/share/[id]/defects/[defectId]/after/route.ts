import { db } from "@/lib/db";
import { verifyFix } from "@/lib/ai";
import { isSameOrigin } from "@/lib/authorization";
import { handleError, jsonError } from "@/lib/http";
import { verifyShareToken } from "@/lib/share-token";
import { readPhoto, savePhoto, validateImage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

/**
 * Contractor uploads an "after" photo (multipart field `photo`).
 * The AI compares it with the "before" photo, then the defect waits for the owner (pending_review).
 * A contractor can never mark a defect fixed; only the owner's approval does that.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; defectId: string }> },
) {
  try {
    if (!isSameOrigin(request)) return jsonError("Forbidden origin", 403);

    const { id: token, defectId } = await params;
    const inspectionId = verifyShareToken(token);
    if (!inspectionId) return jsonError("Invalid or expired link", 404);

    const defect = await db.defect.findFirst({
      where: { id: defectId, inspectionId, inspection: { userId: { not: null } } },
      select: { id: true, status: true, photo: true, title: true, description: true, category: true },
    });
    if (!defect) return jsonError("Defect not found", 404);
    if (defect.status === "fixed") return jsonError("This defect is already marked fixed.", 409);
    if (defect.status === "pending_review") return jsonError("Already submitted. Waiting for the owner to check it.", 409);

    const file = (await request.formData()).get("photo");
    if (!(file instanceof File)) return jsonError('Send the image in a "photo" field');
    const after = await validateImage(file);

    const before = await readPhoto(defect.photo);
    const check = before
      ? await verifyFix({ buffer: before.data, mime: before.mime }, after, defect)
      : { verdict: "unclear" as const, note: "The original photo could not be loaded for comparison." };

    const afterPhoto = await savePhoto(after.buffer, after.mime);

    // Only move forward if it is still open (guards against double submits).
    const result = await db.defect.updateMany({
      where: { id: defect.id, inspectionId, status: "open" },
      data: {
        status: "pending_review",
        afterPhoto,
        aiVerdict: check.verdict,
        aiNote: check.note,
        afterSubmittedAt: new Date(),
        reviewNote: null,
      },
    });
    if (result.count === 0) return jsonError("This defect was just updated. Refresh and try again.", 409);

    return Response.json(await db.defect.findUnique({ where: { id: defect.id } }), { headers });
  } catch (err) {
    return handleError(err);
  }
}
