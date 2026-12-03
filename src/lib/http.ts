import { ZodError } from "zod";
import { UploadError } from "./storage";

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return Response.json({ error: message, ...extra }, { status });
}

/** Turn any thrown error into a clean JSON response (never leaks stack traces). */
export function handleError(err: unknown) {
  if (err instanceof ZodError) {
    return jsonError("Invalid input", 400, {
      issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof UploadError) return jsonError(err.message, 400);
  if (err instanceof SyntaxError) return jsonError("Request body is not valid JSON", 400);
  console.error(err);
  return jsonError("Something went wrong on the server", 500);
}

/** Prisma "record not found" (P2025) -> 404 */
export function isNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2025";
}
