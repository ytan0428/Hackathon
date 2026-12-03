import { db } from "@/lib/db";
import { handleError, jsonError } from "@/lib/http";
import { DefectInput } from "@/lib/validation";

export const runtime = "nodejs";

/** Add one more defect to an existing inspection. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const data = DefectInput.parse(await request.json());
    const exists = await db.inspection.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return jsonError("Inspection not found", 404);
    const defect = await db.defect.create({ data: { ...data, inspectionId: id } });
    return Response.json(defect, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
