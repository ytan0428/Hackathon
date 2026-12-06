export const CATEGORIES = [
  "crack",
  "water_leak_stain",
  "hollow_or_uneven_tile",
  "paint_defect",
  "door_window_issue",
  "plumbing",
  "electrical",
  "ceiling_defect",
  "flooring_defect",
  "other",
] as const;

export const SEVERITIES = ["low", "medium", "high"] as const;
export const STATUSES = ["open", "pending_review", "fixed"] as const;
/** What the owner is allowed to set directly. pending_review is only reached by a contractor upload. */
export const OWNER_STATUSES = ["open", "fixed"] as const;
export const AI_VERDICTS = ["fixed", "not_fixed", "unclear"] as const;

export const ROOMS = [
  "Living room",
  "Dining area",
  "Kitchen",
  "Master bedroom",
  "Bedroom 2",
  "Bedroom 3",
  "Master bathroom",
  "Common bathroom",
  "Balcony",
  "Corridor",
  "Yard / Exterior",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];
export type Severity = (typeof SEVERITIES)[number];
