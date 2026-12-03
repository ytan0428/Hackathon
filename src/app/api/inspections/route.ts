import { db } from "@/lib/db";
import { handleError } from "@/lib/http";
import { InspectionInput } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  try {
    const inspections = await db.inspection.findMany({
      orderBy: { createdAt: "desc" },
      include: { defects: { select: { severity: true, status: true } } },
    });
    return Response.json(
      inspections.map(({ defects, ...i }) => ({
        ...i,
        counts: {
          total: defects.length,
          open: defects.filter((d) => d.status === "open").length,
          high: defects.filter((d) => d.severity === "high").length,
          medium: defects.filter((d) => d.severity === "medium").length,
          low: defects.filter((d) => d.severity === "low").length,
        },
      })),
    );
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { defects, ...data } = InspectionInput.parse(await request.json());
    const inspection = await db.inspection.create({
      data: { ...data, defects: { create: defects } },
      include: { defects: true },
    });
    return Response.json(inspection, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
