/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { CATEGORY_LABELS, SEVERITY_LABELS, photoUrl, type Defect } from "@/lib/api";

export function SeverityPill({ severity }: { severity: Defect["severity"] }) {
  return <span className={`pill pill-${severity}`}>{SEVERITY_LABELS[severity]}</span>;
}

/** Read-only defect card with photo. `actions` is where each screen puts its own buttons. */
export function DefectView({
  defect,
  actions,
  imageUrl,
}: {
  defect: Defect;
  actions?: ReactNode;
  imageUrl?: string;
}) {
  return (
    <article className="defect" data-sev={defect.severity} data-status={defect.status}>
      <div className="tape" aria-hidden="true" />
      <div className="defect-body with-photo">
        <a className="defect-photo-link" href={imageUrl ?? photoUrl(defect.photo)} target="_blank" rel="noreferrer">
          <img className="defect-photo" src={imageUrl ?? photoUrl(defect.photo)} alt={`Photo of: ${defect.title}`} loading="lazy" />
        </a>
        <div className="stack-sm">
          <div className="row">
            <SeverityPill severity={defect.severity} />
            <span className="pill pill-plain">{CATEGORY_LABELS[defect.category]}</span>
            {defect.status === "fixed" && <span className="pill pill-fixed">Fixed</span>}
            {defect.status === "pending_review" && <span className="pill pill-medium">Awaiting review</span>}
          </div>
          <h3 className="defect-title">{defect.title}</h3>
          {defect.description && <p>{defect.description}</p>}
          {defect.recommendation && (
            <p className="reco">
              <b>To do:</b> {defect.recommendation}
            </p>
          )}
          {defect.status === "open" && defect.reviewNote && (
            <p className="banner banner-error" role="status">
              <b>Needs rework:</b> {defect.reviewNote}
            </p>
          )}
          {actions}
        </div>
      </div>
    </article>
  );
}
