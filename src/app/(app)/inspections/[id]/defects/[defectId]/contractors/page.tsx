"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { CATEGORY_LABELS, errorMessage, getInspection, type Inspection } from "@/lib/api";
import { SeverityPill } from "@/components/DefectView";
import {
  contractorsForDefect,
  estimateRange,
  formatRange,
  PRICE_TIERS,
  TIER_LABELS,
  TRADE_LABELS,
  type PriceTier,
  type Trade,
} from "@/lib/contractors";

type SortMode = "tier" | "rating" | "price";

const SORT_LABELS: Record<SortMode, string> = {
  tier: "Sort: price tier",
  rating: "Sort: rating",
  price: "Sort: estimate (low to high)",
};

export default function ContractorsForDefectPage() {
  const { id, defectId } = useParams<{ id: string; defectId: string }>();
  const [data, setData] = useState<Inspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<PriceTier | "all">("all");
  const [tradeFilter, setTradeFilter] = useState<Trade | "all">("all");
  const [sort, setSort] = useState<SortMode>("tier");

  useEffect(() => {
    let ignore = false;
    getInspection(id)
      .then((d) => !ignore && setData(d))
      .catch((e) => !ignore && setError(errorMessage(e)));
    return () => {
      ignore = true;
    };
  }, [id, attempt]);

  const defect = useMemo(() => data?.defects.find((d) => d.id === defectId) ?? null, [data, defectId]);

  const contractors = useMemo(() => {
    if (!defect) return [];
    const withPrice = contractorsForDefect(defect.category).map((c) => ({ ...c, range: estimateRange(defect.category, defect.severity, c.priceTier) }));
    const tierRank = (t: PriceTier) => PRICE_TIERS.indexOf(t);
    return withPrice
      .filter((c) => tierFilter === "all" || c.priceTier === tierFilter)
      .filter((c) => tradeFilter === "all" || c.trade === tradeFilter)
      .sort((a, b) => {
        if (sort === "rating") return b.rating - a.rating;
        if (sort === "price") return a.range.min - b.range.min;
        return tierRank(a.priceTier) - tierRank(b.priceTier) || b.rating - a.rating;
      });
  }, [defect, tierFilter, tradeFilter, sort]);

  const availableTrades = useMemo(
    () => (defect ? contractorsForDefect(defect.category).map((c) => c.trade) : []),
    [defect],
  );

  async function copyPhone(name: string, phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setNotice(`${name}'s number (${phone}) copied to clipboard.`);
    } catch {
      window.prompt(`Copy ${name}'s number:`, phone);
    }
  }

  function retry() {
    setError(null);
    setAttempt((n) => n + 1);
  }

  if (error)
    return (
      <div className="banner banner-error stack-sm" role="alert">
        <p>{error}</p>
        <div>
          <button className="btn btn-sm" onClick={retry}>
            Try again
          </button>
        </div>
      </div>
    );
  if (!data) return <p className="muted">Loading defect…</p>;
  if (!defect)
    return (
      <div className="panel empty stack-sm">
        <h2>Defect not found in this inspection</h2>
        <p className="muted">It may have been deleted.</p>
        <Link href={`/inspections/${id}`} className="btn">
          Back to inspection
        </Link>
      </div>
    );

  return (
    <div className="stack">
      <div>
        <Link href={`/inspections/${id}`} className="btn btn-sm btn-quiet">
          &larr; Back to {data.propertyName}
        </Link>
      </div>

      {notice && (
        <div className="banner banner-ok" role="status">
          {notice}
        </div>
      )}

      <section className="defect" data-sev={defect.severity} data-status={defect.status} aria-label="Defect summary">
        <div className="tape" aria-hidden="true" />
        <div className="defect-body">
          <div className="row">
            <SeverityPill severity={defect.severity} />
            <span className="pill pill-plain">{CATEGORY_LABELS[defect.category]}</span>
            {defect.status === "fixed" && <span className="pill pill-fixed">Fixed</span>}
          </div>
          <h1 className="defect-title">{defect.title}</h1>
          {defect.description && <p>{defect.description}</p>}
          {defect.recommendation && (
            <p className="reco">
              <b>To do:</b> {defect.recommendation}
            </p>
          )}
          <p className="muted small">
            {[
              defect.room,
              data.propertyName,
              data.address,
              format(new Date(defect.createdAt), "d MMM yyyy"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </section>

      <section className="panel stack-sm" aria-label="Filters">
        <div className="grid-2">
          <div className="field">
            <label htmlFor="tier-filter">Price range</label>
            <select id="tier-filter" className="select" value={tierFilter} onChange={(e) => setTierFilter(e.target.value as PriceTier | "all")}>
              <option value="all">All tiers</option>
              {PRICE_TIERS.map((t) => (
                <option key={t} value={t}>
                  {TIER_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="trade-filter">Trade</label>
            <select id="trade-filter" className="select" value={tradeFilter} onChange={(e) => setTradeFilter(e.target.value as Trade | "all")}>
              <option value="all">All trades</option>
              {availableTrades.map((t) => (
                <option key={t} value={t}>
                  {TRADE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="sort">Sort by</label>
          <select id="sort" className="select" value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
            {(Object.keys(SORT_LABELS) as SortMode[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section aria-label="Contractors">
        <div className="room-heading">
          <h2>
            Contractors for {CATEGORY_LABELS[defect.category].toLowerCase()} ({contractors.length})
          </h2>
        </div>
        {contractors.length === 0 ? (
          <div className="panel empty">
            <h3>No contractors match these filters</h3>
          </div>
        ) : (
          <ul className="stack-sm contractor-list">
            {contractors.map((c) => (
              <li key={c.id} className="contractor" data-tier={c.priceTier}>
                <div className="stack-sm">
                  <div className="row-between">
                    <h3>{c.name}</h3>
                    <span className={`pill ${TIER_PILL[c.priceTier]}`}>
                      {TIER_LABELS[c.priceTier]} · {formatRange(c.range)}
                    </span>
                  </div>
                  <div className="row">
                    <span className="pill pill-plain">{TRADE_LABELS[c.trade]}</span>
                    <span className="rating" aria-label={`Rated ${c.rating} out of 5`}>
                      {"★".repeat(Math.round(c.rating))} {c.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="muted">{c.notes}</p>
                  <div className="row">
                    <a className="btn btn-sm btn-primary" href={`tel:${c.phone.replace(/ /g, "")}`}>
                      Call {c.phone}
                    </a>
                    <button className="btn btn-sm" onClick={() => copyPhone(c.name, c.phone)}>
                      Copy number
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small estimates-note">
          Estimates are rough guides based on the defect type and severity, for budgeting only. Confirm the price with each
          contractor.
        </p>
      </section>
    </div>
  );
}

const TIER_PILL: Record<PriceTier, string> = {
  budget: "pill-low",
  standard: "pill-medium",
  premium: "pill-high",
};
