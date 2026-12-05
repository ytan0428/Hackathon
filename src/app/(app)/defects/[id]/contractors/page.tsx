"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CATEGORY_LABELS, SEVERITY_LABELS } from "@/lib/api";
import {
  matchContractors,
  PRICE_TIER_LABELS,
  TRADE_LABELS,
  type ContractorQuote,
  type DefectBrief,
  type PriceTier,
  isCategory,
} from "@/lib/contractors";
import { SEVERITIES, type Severity } from "@/lib/constants";
import { SeverityPill } from "@/components/DefectView";

const isSeverity = (value: string): value is Severity => (SEVERITIES as readonly string[]).includes(value);

type SortKey = "price" | "rating";

function readBrief(params: URLSearchParams): DefectBrief | null {
  const get = (key: string) => params.get(key) ?? "";
  // Query params arrive as plain strings; validate against known enum values first.
  const category = get("category");
  const severity = get("severity");
  if (!get("defectId") || !get("title") || !isCategory(category) || !isSeverity(severity)) return null;
  return {
    id: get("defectId"),
    category,
    severity,
    title: get("title"),
    description: get("description"),
    room: get("room"),
    inspectionId: get("inspectionId"),
  };
}

function formatEstimate({ min, max }: { min: number; max: number }) {
  return `RM ${min.toLocaleString()} – ${max.toLocaleString()}`;
}

function CopyPhoneButton({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this phone number:", phone);
    }
  }
  return (
    <button className="btn btn-sm btn-quiet" onClick={copy}>
      {copied ? "Copied!" : "Copy number"}
    </button>
  );
}

export default function ContractorsPage() {
  return (
    <Suspense fallback={<p className="muted">Loading contractors…</p>}>
      <ContractorsContent />
    </Suspense>
  );
}

function ContractorsContent() {
  const params = useSearchParams();
  const brief = useMemo(() => readBrief(params), [params]);
  const [tier, setTier] = useState<PriceTier | "all">("all");
  const [sort, setSort] = useState<SortKey>("price");

  const quotes: ContractorQuote[] = useMemo(
    () => (brief ? matchContractors(brief) : []),
    [brief],
  );
  const filtered = useMemo(
    () =>
      [...quotes]
        .filter((c) => tier === "all" || c.tier === tier)
        .sort((a, b) => (sort === "price" ? a.estimate.min - b.estimate.min : b.rating - a.rating)),
    [quotes, tier, sort],
  );

  if (!brief)
    return (
      <div className="panel empty">
        <h2>No defect selected</h2>
        <p className="muted">Open an inspection and pick a defect to find matching contractors.</p>
        <Link className="btn btn-primary" href="/">
          Go to inspections
        </Link>
      </div>
    );

  return (
    <div className="stack">
      <div className="stack-sm">
        <Link className="back-link" href={`/inspections/${brief.inspectionId}`}>
          ← Back to inspection
        </Link>
        <h1>Find Contractor</h1>
      </div>

      <section className="panel stack-sm" aria-label="Selected defect">
        <div className="row">
          <SeverityPill severity={brief.severity} />
          <span className="pill pill-plain">{CATEGORY_LABELS[brief.category]}</span>
        </div>
        <h2 className="defect-title">{brief.title}</h2>
        <p className="muted small">
          {[brief.room, `Severity: ${SEVERITY_LABELS[brief.severity]}`].filter(Boolean).join(" · ")}
        </p>
        {brief.description && <p>{brief.description}</p>}
      </section>

      <section className="panel stack-sm" aria-label="Filters">
        <div className="field">
          <label htmlFor="tier-filter">Price range</label>
          <select
            id="tier-filter"
            className="select"
            value={tier}
            onChange={(e) => setTier(e.target.value as PriceTier | "all")}
          >
            <option value="all">All price ranges</option>
            <option value="budget">{PRICE_TIER_LABELS.budget}</option>
            <option value="standard">{PRICE_TIER_LABELS.standard}</option>
            <option value="premium">{PRICE_TIER_LABELS.premium}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="sort-order">Sort by</label>
          <select id="sort-order" className="select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="price">Lowest estimated price</option>
            <option value="rating">Highest rating</option>
          </select>
        </div>
        <p className="muted small">
          Trade: {TRADE_LABELS[brief.category]} · {filtered.length} of {quotes.length} contractors
        </p>
      </section>

      {filtered.length === 0 ? (
        <div className="panel empty">
          <h2>No contractors in this price range</h2>
          <p className="muted">Try another price range, or clear the filter.</p>
          <button className="btn" onClick={() => setTier("all")}>
            Show all price ranges
          </button>
        </div>
      ) : (
        <div className="stack-sm">
          {filtered.map((c) => (
            <article key={c.id} className="panel contractor-card" aria-label={c.name}>
              <div className="row-between">
                <div className="stack-sm">
                  <h3 className="defect-title">{c.name}</h3>
                  <p className="muted small">{TRADE_LABELS[brief.category]}</p>
                </div>
                <span className={`pill pill-tier-${c.tier}`}>{PRICE_TIER_LABELS[c.tier]}</span>
              </div>
              <div className="row contractor-estimates">
                <strong>{formatEstimate(c.estimate)}</strong>
                <span className="pill pill-plain">★ {c.rating.toFixed(1)}</span>
              </div>
              <p className="muted small">{c.note}</p>
              <div className="row">
                <a className="btn btn-primary btn-sm" href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>
                  Call {c.phone}
                </a>
                <CopyPhoneButton phone={c.phone} />
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="muted small">
        Estimates are indicative only and based on the defect&apos;s severity. Final quotes depend on the on-site
        assessment by each contractor.
      </p>
    </div>
  );
}
