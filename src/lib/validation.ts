import { z } from "zod";
import { CATEGORIES, OWNER_STATUSES, SEVERITIES } from "./constants";
import { isSafeFilename } from "./storage";

export const DefectInput = z.object({
  photo: z.string().refine(isSafeFilename, "Invalid photo filename"),
  category: z.enum(CATEGORIES),
  severity: z.enum(SEVERITIES),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(600).default(""),
  room: z.string().trim().min(1).max(60),
  recommendation: z.string().trim().max(300).optional().nullable(),
});

export const InspectionInput = z.object({
  propertyName: z.string().trim().min(1).max(120),
  address: z.string().trim().max(200).optional().nullable(),
  inspector: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  defects: z.array(DefectInput).max(100).default([]),
});

export const DefectPatch = z
  .object({
    category: z.enum(CATEGORIES),
    severity: z.enum(SEVERITIES),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(600),
    room: z.string().trim().min(1).max(60),
    recommendation: z.string().trim().max(300).nullable(),
    status: z.enum(OWNER_STATUSES),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Nothing to update");
