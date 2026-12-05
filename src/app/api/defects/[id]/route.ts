import { db } from "@/lib/db";
import { handleError, isNotFound, jsonError } from "@/lib/http";
import { DefectPatch } from "@/lib/validation";

export const runtime = "nodejs";

/** Edit a defect (fix the AI's category, change severity, mark fixed...). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const data = DefectPatch.parse(await request.json());
    const defect = await db.defect.update({ where: { id }, data });
    return Response.json(defect);
  } catch (err) {
    if (isNotFound(err)) return jsonError("Defect not found", 404);
    return handleError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await db.defect.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (isNotFound(err)) return jsonError("Defect not found", 404);
    return handleError(err);
  }
}
