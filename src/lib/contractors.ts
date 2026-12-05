import type { Category, Severity } from "./constants";

/** Trades that can repair the defects this app inspects. Maps to a `trade` column later. */
export const TRADES = [
  "general_contractor",
  "plumber",
  "electrician",
  "painter",
  "tiler",
  "carpenter",
  "handyman",
] as const;

export type Trade = (typeof TRADES)[number];

export const TRADE_LABELS: Record<Trade, string> = {
  general_contractor: "General contractor",
  plumber: "Plumber",
  electrician: "Electrician",
  painter: "Painter",
  tiler: "Tiler",
  carpenter: "Carpenter (doors & windows)",
  handyman: "Handyman",
};

export const PRICE_TIERS = ["budget", "standard", "premium"] as const;

export type PriceTier = (typeof PRICE_TIERS)[number];

export const TIER_LABELS: Record<PriceTier, string> = {
  budget: "Budget",
  standard: "Standard",
  premium: "Premium",
};

export type Contractor = {
  id: string;
  name: string;
  trade: Trade;
  priceTier: PriceTier;
  /** 0–5, one decimal. */
  rating: number;
  notes: string;
  phone: string;
};

/** Rough repair cost for one defect before severity/tier adjustments. Replace with real quotes when a provider exists. */
const BASE_PRICE: Record<Category, { min: number; max: number }> = {
  crack: { min: 80, max: 250 },
  water_leak_stain: { min: 150, max: 600 },
  hollow_or_uneven_tile: { min: 60, max: 400 },
  paint_defect: { min: 50, max: 300 },
  door_window_issue: { min: 60, max: 350 },
  plumbing: { min: 80, max: 500 },
  electrical: { min: 80, max: 450 },
  ceiling_defect: { min: 120, max: 500 },
  flooring_defect: { min: 100, max: 600 },
  other: { min: 60, max: 400 },
};

const CATEGORY_TRADES: Record<Category, readonly Trade[]> = {
  crack: ["general_contractor", "painter"],
  water_leak_stain: ["plumber", "general_contractor"],
  hollow_or_uneven_tile: ["tiler"],
  paint_defect: ["painter"],
  door_window_issue: ["carpenter"],
  plumbing: ["plumber"],
  electrical: ["electrician"],
  ceiling_defect: ["general_contractor", "painter"],
  flooring_defect: ["tiler", "carpenter"],
  other: ["handyman", "general_contractor"],
};

const SEVERITY_MULTIPLIER: Record<Severity, number> = { low: 0.7, medium: 1, high: 1.6 };
const TIER_MULTIPLIER: Record<PriceTier, number> = { budget: 0.7, standard: 1, premium: 1.8 };

const round10 = (n: number) => Math.round(n / 10) * 10;

export type PriceRange = { min: number; max: number };

/** Estimated price range for this contractor tier fixing this defect. */
export function estimateRange(category: Category, severity: Severity, tier: PriceTier): PriceRange {
  const base = BASE_PRICE[category];
  const m = SEVERITY_MULTIPLIER[severity] * TIER_MULTIPLIER[tier];
  return { min: round10(base.min * m), max: round10(base.max * m) };
}

export const formatPrice = (n: number) => `$${n}`;

export const formatRange = (r: PriceRange) => `${formatPrice(r.min)} – ${formatPrice(r.max)}`;

/** Contractors whose trade covers this defect type, best rated first. */
export function contractorsForDefect(category: Category): Contractor[] {
  const trades = CATEGORY_TRADES[category];
  return CONTRACTORS.filter((c) => trades.includes(c.trade)).sort((a, b) => b.rating - a.rating);
}

/** Mock/seed data. Structured like a future Prisma `Contractor` model so it can be swapped for `db.contractor.findMany`. */
const CONTRACTORS: Contractor[] = [
  { id: "gc-1", name: "Ahmad Renovation Works", trade: "general_contractor", priceTier: "standard", rating: 4.7, notes: "HDB-registered, small repair jobs welcome. Replies within a day.", phone: "+65 8123 4567" },
  { id: "gc-2", name: "Heng Building Services", trade: "general_contractor", priceTier: "premium", rating: 4.9, notes: "Licensed builder for structural work; full warranty on repairs.", phone: "+65 6734 2210" },
  { id: "gc-3", name: "Fix-It-All Contractors", trade: "general_contractor", priceTier: "budget", rating: 4.3, notes: "No-frills patch-up jobs. Cash or PayNow.", phone: "+65 9012 3344" },

  { id: "pl-1", name: "SwiftFlow Plumbing", trade: "plumber", priceTier: "standard", rating: 4.6, notes: "Leak tracing included in the first visit.", phone: "+65 8554 1122" },
  { id: "pl-2", name: "Precision Pipe Works", trade: "plumber", priceTier: "premium", rating: 4.8, notes: "Thermal-imaging leak detection, PUB-licensed.", phone: "+65 6789 0145" },
  { id: "pl-3", name: "Uncle Tan Plumbing", trade: "plumber", priceTier: "budget", rating: 4.4, notes: "40 years of experience. Simple fixes same-day.", phone: "+65 9234 8877" },

  { id: "el-1", name: "BrightVolt Electrical", trade: "electrician", priceTier: "standard", rating: 4.5, notes: "Licensed electrical worker on every job.", phone: "+65 8765 4321" },
  { id: "el-2", name: "SafeHands Electric", trade: "electrician", priceTier: "premium", rating: 4.9, notes: "Full safety inspection report with every repair.", phone: "+65 6543 2109" },
  { id: "el-3", name: "PowerUp Electrical Services", trade: "electrician", priceTier: "budget", rating: 4.2, notes: "Quick socket and switch replacements.", phone: "+65 9887 6655" },

  { id: "pa-1", name: "ColourCraft Painters", trade: "painter", priceTier: "standard", rating: 4.6, notes: "Colour-matching for touch-ups, low-VOC paint.", phone: "+65 8442 6688" },
  { id: "pa-2", name: "LuxeWall Finishes", trade: "painter", priceTier: "premium", rating: 4.8, notes: "Skim-coat and repaint; 3-year workmanship warranty.", phone: "+65 6221 4478" },
  { id: "pa-3", name: "FreshCoat Painting", trade: "painter", priceTier: "budget", rating: 4.1, notes: "Touch-up specials for BTO units.", phone: "+65 9110 2233" },

  { id: "ti-1", name: "TilePro Tiling", trade: "tiler", priceTier: "standard", rating: 4.7, notes: "Hollow-tile rebedding without hacking whole floors.", phone: "+65 8330 9922" },
  { id: "ti-2", name: "MasterTile Craftsmen", trade: "tiler", priceTier: "premium", rating: 4.9, notes: "Marble and homogeneous tiles, dust-free grinding.", phone: "+65 6445 7712" },
  { id: "ti-3", name: "QuickTile Fix", trade: "tiler", priceTier: "budget", rating: 4.0, notes: "Single-tile replacements, next-day slots.", phone: "+65 9007 5544" },

  { id: "ca-1", name: "WoodWorks Carpentry", trade: "carpenter", priceTier: "standard", rating: 4.5, notes: "Door and window adjustments, hardware replacement.", phone: "+65 8221 7789" },
  { id: "ca-2", name: "FineDoor & Window", trade: "carpenter", priceTier: "premium", rating: 4.8, notes: "Aluminium and timber specialists; free on-site survey.", phone: "+65 6330 1145" },
  { id: "ca-3", name: "HandyCarp Solutions", trade: "carpenter", priceTier: "budget", rating: 4.2, notes: "Squeaky hinges and jamming doors sorted fast.", phone: "+65 9778 2210" },

  { id: "hm-1", name: "Mr. Fix-It Handyman Services", trade: "handyman", priceTier: "budget", rating: 4.4, notes: "Hourly rate for odd jobs; brings own tools.", phone: "+65 8125 9678" },
  { id: "hm-2", name: "AnyRepairs SG", trade: "handyman", priceTier: "standard", rating: 4.5, notes: "One contractor for mixed small defects.", phone: "+65 9234 6750" },
];
