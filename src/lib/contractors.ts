import { CATEGORIES, type Category } from "./constants";

/**
 * Contractor matching for defects. This module is mock/seed data on purpose:
 * swap `CONTRACTORS` (and `matchContractors`) for a real API call or Prisma
 * query later without touching any UI code.
 */

export type PriceTier = "budget" | "standard" | "premium";

export type Contractor = {
  id: string;
  name: string;
  /** Trades this contractor covers, keyed by defect category. */
  trades: Category[];
  /** Base multiplier on the defect's estimate; drives the price tier. */
  tier: PriceTier;
  rating: number; // 1–5
  note: string;
  phone: string;
};

export const PRICE_TIER_LABELS: Record<PriceTier, string> = {
  budget: "Budget",
  standard: "Standard",
  premium: "Premium",
};

export const TRADE_LABELS: Record<Category, string> = {
  crack: "Structural / Plastering",
  water_leak_stain: "Waterproofing",
  hollow_or_uneven_tile: "Tiling",
  paint_defect: "Painting",
  door_window_issue: "Carpentry",
  plumbing: "Plumbing",
  electrical: "Electrical",
  ceiling_defect: "Ceiling / Gypsum",
  flooring_defect: "Flooring",
  other: "General Handyman",
};

/**
 * Rough repair cost per severity, in RM, before the contractor's tier
 * multiplier. Mock figures for demo purposes only.
 */
const SEVERITY_BASE_COST: Record<"low" | "medium" | "high", number> = {
  low: 150,
  medium: 450,
  high: 1200,
};

const TIER_MULTIPLIER: Record<PriceTier, number> = {
  budget: 0.8,
  standard: 1,
  premium: 1.5,
};

export type ContractorQuote = Contractor & {
  /** Estimated repair price range in RM for the matched defect. */
  estimate: { min: number; max: number };
};

export type DefectBrief = {
  id: string;
  category: Category;
  severity: "low" | "medium" | "high";
  title: string;
  description: string;
  room: string;
  inspectionId: string;
};

export const CONTRACTORS: Contractor[] = [
  {
    id: "c1",
    name: "WallFix Solutions",
    trades: ["crack", "paint_defect", "ceiling_defect"],
    tier: "budget",
    rating: 3.9,
    note: "Fast turnaround for plaster and repaint jobs. 3-month workmanship warranty.",
    phone: "+603-7887-1001",
  },
  {
    id: "c2",
    name: "AquaSeal Waterproofing",
    trades: ["water_leak_stain", "plumbing", "ceiling_defect"],
    tier: "standard",
    rating: 4.6,
    note: "Specialises in bathroom and roof leaks. Free re-inspection after repair.",
    phone: "+603-7887-1002",
  },
  {
    id: "c3",
    name: "PrimeTile Works",
    trades: ["hollow_or_uneven_tile", "flooring_defect", "water_leak_stain"],
    tier: "standard",
    rating: 4.4,
    note: "Regrouting, tile replacement and level matching for common tile sizes.",
    phone: "+603-7887-1003",
  },
  {
    id: "c4",
    name: "Precision Interior Renovations",
    trades: ["paint_defect", "ceiling_defect", "flooring_defect", "door_window_issue"],
    tier: "premium",
    rating: 4.8,
    note: "Premium finishes, project manager assigned, 12-month workmanship warranty.",
    phone: "+603-7887-1004",
  },
  {
    id: "c5",
    name: "SafeWire Electrical Services",
    trades: ["electrical"],
    tier: "standard",
    rating: 4.7,
    note: "SURTN-registered electricians. Same-day service for high-severity faults.",
    phone: "+603-7887-1005",
  },
  {
    id: "c6",
    name: "HomeHero Handyman",
    trades: ["door_window_issue", "plumbing", "electrical", "other"],
    tier: "budget",
    rating: 4.1,
    note: "General handyman for small multi-trade jobs. Hourly rates, same-day slots.",
    phone: "+603-7887-1006",
  },
  {
    id: "c7",
    name: "StructSure Engineering",
    trades: ["crack", "ceiling_defect"],
    tier: "premium",
    rating: 4.9,
    note: "Structural crack assessment with engineer report. Suitable for high severity.",
    phone: "+603-7887-1007",
  },
  {
    id: "c8",
    name: "FlowPro Plumbing",
    trades: ["plumbing", "water_leak_stain"],
    tier: "budget",
    rating: 3.8,
    note: "Leak tracing and pipe repairs at budget rates. Quoted after on-site check.",
    phone: "+603-7887-1008",
  },
  {
    id: "c9",
    name: "LuxeFloor & Doors",
    trades: ["flooring_defect", "door_window_issue", "hollow_or_uneven_tile"],
    tier: "premium",
    rating: 4.5,
    note: "Hardwood, vinyl and door alignment specialists with showroom consultations.",
    phone: "+603-7887-1009",
  },
];

function roundPrice(value: number) {
  return Math.round(value / 10) * 10;
}

/** Contractors covering the defect's trade, each with a mock price estimate. */
export function matchContractors(defect: Pick<DefectBrief, "category" | "severity">): ContractorQuote[] {
  const base = SEVERITY_BASE_COST[defect.severity];
  return CONTRACTORS.filter((c) => c.trades.includes(defect.category))
    .map((c) => {
      const mid = base * TIER_MULTIPLIER[c.tier];
      return {
        ...c,
        estimate: { min: roundPrice(mid * 0.85), max: roundPrice(mid * 1.15) },
      };
    })
    .sort((a, b) => a.estimate.min - b.estimate.min);
}

export const isCategory = (value: string): value is Category =>
  (CATEGORIES as readonly string[]).includes(value);
