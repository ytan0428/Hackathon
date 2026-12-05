import { db } from "@/lib/db";
import { handleError, isNotFound, jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const inspection = await db.inspection.findUnique({
      where: { id },
      include: { defects: { orderBy: [{ room: "asc" }, { createdAt: "asc" }] } },
    });
    if (!inspection) return jsonError("Inspection not found", 404);
    return Response.json(inspection);
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await db.inspection.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (isNotFound(err)) return jsonError("Inspection not found", 404);
    return handleError(err);
  }
}
