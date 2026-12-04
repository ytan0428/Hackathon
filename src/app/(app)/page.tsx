"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { errorMessage, listInspections, type InspectionSummary } from "@/lib/api";

export default function InspectionsPage() {
  const [items, setItems] = useState<InspectionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    listInspections()
      .then((data) => !ignore && setItems(data))
      .catch((e) => !ignore && setError(errorMessage(e)));
    return () => {
      ignore = true;
    };
  }, [attempt]);

  function retry() {
    setError(null);
    setAttempt((n) => n + 1);
  }

  return (
    <div className="stack">
      <div className="row-between">
        <h1>Inspections</h1>
        <Link href="/new" className="btn btn-primary">
          New inspection
        </Link>
      </div>

      {error && (
        <div className="banner banner-error stack-sm" role="alert">
          <p>{error}</p>
          <div>
            <button className="btn btn-sm" onClick={retry}>
              Try again
            </button>
          </div>
        </div>
      )}

      {!error && items === null && <p className="muted">Loading inspections…</p>}

      {items && items.length === 0 && (
        <div className="panel empty">
          <h2>No inspections yet</h2>
          <p className="muted">Take a photo of a defect and DefectAI drafts the report for you to check.</p>
          <Link href="/new" className="btn btn-primary">
            Start the first inspection
          </Link>
        </div>
      )}

      {items && items.length > 0 && (
        <ul className="rows">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={`/inspections/${i.id}`} className="row-link">
                <strong>{i.propertyName}</strong>
                <span className="muted small">
                  {i.address ? `${i.address} · ` : ""}
                  {format(new Date(i.createdAt), "d MMM yyyy")}
                </span>
                <span className="row">
                  {i.counts.total === 0 ? (
                    <span className="pill pill-plain">No defects</span>
                  ) : (
                    <>
                      <span className="pill pill-plain">
                        {i.counts.open} open of {i.counts.total}
                      </span>
                      {i.counts.high > 0 && <span className="pill pill-high">{i.counts.high} high</span>}
                      {i.counts.medium > 0 && <span className="pill pill-medium">{i.counts.medium} medium</span>}
                      {i.counts.low > 0 && <span className="pill pill-low">{i.counts.low} low</span>}
                    </>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
