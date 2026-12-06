/* eslint-disable @next/next/no-img-element */
import type { AiVerdict, Defect } from "@/lib/api";

const VERDICT: Record<AiVerdict, { label: string; cls: string }> = {
  fixed: { label: "AI: looks fixed", cls: "pill-low" },
  not_fixed: { label: "AI: looks NOT fixed", cls: "pill-high" },
  unclear: { label: "AI: unclear", cls: "pill-medium" },
};

/** The contractor's "after" photo with the AI's opinion. Used on both the owner and contractor screens. */
export function FixProof({ defect, afterSrc }: { defect: Defect; afterSrc: string }) {
  const verdict = defect.aiVerdict ? VERDICT[defect.aiVerdict] : null;
  return (
    <div className="proof">
      <strong className="small">After photo from the contractor</strong>
      <a className="proof-photo-link" href={afterSrc} target="_blank" rel="noreferrer">
        <img className="proof-photo" src={afterSrc} alt={`After photo for: ${defect.title}`} loading="lazy" />
      </a>
      {verdict && (
        <div className="row">
          <span className={`pill ${verdict.cls}`}>{verdict.label}</span>
        </div>
      )}
      {defect.aiNote && <p className="muted small">{defect.aiNote}</p>}
    </div>
  );
}
