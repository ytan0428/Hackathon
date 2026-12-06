import { CATEGORIES, type Category, type Severity } from "./constants";

export type Status = "open" | "pending_review" | "fixed";
export type AiVerdict = "fixed" | "not_fixed" | "unclear";

export type Defect = {
  id: string;
  inspectionId: string;
  photo: string;
  category: Category;
  severity: Severity;
  title: string;
  description: string;
  room: string;
  recommendation: string | null;
  status: Status;
  createdAt: string;
  /** Contractor's proof of repair and the checks on it. */
  afterPhoto: string | null;
  aiVerdict: AiVerdict | null;
  aiNote: string | null;
  afterSubmittedAt: string | null;
  reviewNote: string | null;
};

export type Inspection = {
  id: string;
  propertyName: string;
  address: string | null;
  inspector: string | null;
  notes: string | null;
  createdAt: string;
  defects: Defect[];
};

export type InspectionSummary = Omit<Inspection, "defects"> & {
  counts: { total: number; open: number; high: number; medium: number; low: number };
};

export type Suggestion = {
  category: string;
  severity: Severity;
  title: string;
  description: string;
  recommendation?: string | null;
};

export type NewDefect = {
  photo: string;
  category: Category;
  severity: Severity;
  title: string;
  description: string;
  room: string;
  recommendation?: string;
};

export type DefectEdit = Partial<
  Pick<Defect, "category" | "severity" | "title" | "description" | "room" | "recommendation">
> & { status?: "open" | "fixed" };

export const CATEGORY_LABELS: Record<Category, string> = {
  crack: "Crack",
  water_leak_stain: "Water leak or stain",
  hollow_or_uneven_tile: "Hollow or uneven tile",
  paint_defect: "Paint defect",
  door_window_issue: "Door or window issue",
  plumbing: "Plumbing",
  electrical: "Electrical",
  ceiling_defect: "Ceiling defect",
  flooring_defect: "Flooring defect",
  other: "Other",
};

export const SEVERITY_LABELS: Record<Severity, string> = { low: "Low", medium: "Medium", high: "High" };

export function toCategory(value: string): Category {
  return (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : "other";
}

export const photoUrl = (filename: string) => `/api/photos/${filename}`;
/** Person C builds the PDF route. If they pick a different path, change it here only. */
export const pdfUrl = (inspectionId: string) => `/api/inspections/${inspectionId}/pdf`;
export const shareUrl = (inspectionId: string) => `${window.location.origin}/share/${inspectionId}`;

export class ApiError extends Error {}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const issues = Array.isArray(body?.issues)
      ? ` (${body.issues.map((i: { path: string; message: string }) => `${i.path}: ${i.message}`).join("; ")})`
      : "";
    throw new ApiError((body?.error ?? `Request failed (${res.status})`) + issues);
  }
  return body as T;
}

const json = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export function analyzePhoto(file: File) {
  const form = new FormData();
  form.append("photo", file);
  return request<{ photo: string; defects: Suggestion[]; aiError?: string }>("/api/analyze", {
    method: "POST",
    body: form,
  });
}

export const listInspections = () => request<InspectionSummary[]>("/api/inspections");
export const getInspection = (id: string) => request<Inspection>(`/api/inspections/${id}`);
export const deleteInspection = (id: string) => request<{ ok: true }>(`/api/inspections/${id}`, { method: "DELETE" });

export const createInspection = (data: {
  propertyName: string;
  address?: string;
  inspector?: string;
  notes?: string;
  defects: NewDefect[];
}) => request<Inspection>("/api/inspections", json("POST", data));

export const updateDefect = (id: string, patch: DefectEdit) => request<Defect>(`/api/defects/${id}`, json("PATCH", patch));
export const deleteDefect = (id: string) => request<{ ok: true }>(`/api/defects/${id}`, { method: "DELETE" });

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Group defects by room, in the same order as the room picker. */
export function groupByRoom(defects: Defect[], roomOrder: readonly string[]) {
  const map = new Map<string, Defect[]>();
  for (const d of defects) map.set(d.room, [...(map.get(d.room) ?? []), d]);
  const rank = (r: string) => {
    const i = roomOrder.indexOf(r);
    return i === -1 ? roomOrder.length : i;
  };
  return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
}

export type SharedInspection = Pick<
  Inspection,
  "id" | "propertyName" | "address" |
  "createdAt" | "defects"
>;

export const createContractorLink = (
  inspectionId: string
) =>
  request<{ token: string }>(
    `/api/inspections/${inspectionId}/share`,
    { method: "POST" }
  );

export const getSharedInspection = (
  token: string
) =>
  request<SharedInspection>(
    `/api/share/${encodeURIComponent(token)}`
  );

/** Contractor sends the "after" photo; the AI compares it and the owner decides. */
export function submitAfterPhoto(token: string, defectId: string, file: File) {
  const form = new FormData();
  form.append("photo", file);
  return request<Defect>(
    `/api/share/${encodeURIComponent(token)}/defects/${encodeURIComponent(defectId)}/after`,
    { method: "POST", body: form },
  );
}

/** Owner approves (marks fixed) or rejects (back to open, contractor redoes it). */
export const reviewDefect = (id: string, decision: "approve" | "reject", note?: string) =>
  request<Defect>(`/api/defects/${id}/review`, json("POST", { decision, note }));

export const sharedPhotoUrl = (
  token: string,
  filename: string
) =>
  `/api/share/${encodeURIComponent(token)}/photos/${encodeURIComponent(filename)}`;
