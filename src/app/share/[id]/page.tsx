"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { ROOMS } from "@/lib/constants";
import {
  errorMessage,
  getSharedInspection,
  groupByRoom,
  sharedPhotoUrl,
  type Defect,
  type SharedInspection,
} from "@/lib/api";
import { DefectView } from "@/components/DefectView";
import { AfterUpload } from "@/components/AfterUpload";
import { FixProof } from "@/components/FixProof";

/** Public contractor page: view the defects and send a photo of each finished repair. No login. */
export default function SharedInspectionPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<SharedInspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    getSharedInspection(id)
      .then((d) => !ignore && setData(d))
      .catch((e) => !ignore && setError(errorMessage(e)));
    return () => {
      ignore = true;
    };
  }, [id, attempt]);

  function replaceDefect(updated: Defect) {
    setData((d) => (d ? { ...d, defects: d.defects.map((x) => (x.id === updated.id ? updated : x)) } : d));
  }

  const shell = (children: React.ReactNode) => (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true" />
            bAIkilah
          </span>
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );

  if (error)
    return shell(
      <div className="banner banner-error stack-sm" role="alert">
        <p>{error}</p>
        <div>
          <button
            className="btn btn-sm"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      </div>,
    );
  if (!data) return shell(<p className="muted">Loading inspection…</p>);

  const total = data.defects.length;
  const fixed = data.defects.filter((d) => d.status === "fixed").length;
  const waiting = data.defects.filter((d) => d.status === "pending_review").length;
  const groups = groupByRoom(data.defects, ROOMS);

  return shell(
    <div className="stack">
      <div className="stack-sm">
        <h1>{data.propertyName}</h1>
        <p className="muted small">
          {[data.address, format(new Date(data.createdAt), "d MMM yyyy")].filter(Boolean).join(" · ")}
        </p>
        <p>When a repair is finished, take a photo of it. The owner checks the photo before the defect counts as fixed.</p>
      </div>

      <section className="panel stack-sm" aria-label="Progress">
        <strong>
          {fixed} of {total} fixed
        </strong>
        {waiting > 0 && <p className="muted small">{waiting} waiting for the owner to check</p>}
        <div className="progress" aria-hidden="true">
          <div style={{ width: total ? `${(fixed / total) * 100}%` : "0%" }} />
        </div>
      </section>

      {groups.map(([room, defects]) => (
        <section key={room} aria-label={room}>
          <div className="room-heading">
            <h2>{room}</h2>
            <span>
              {defects.length} {defects.length === 1 ? "defect" : "defects"}
            </span>
          </div>
          <div className="stack-sm">
            {defects.map((d) => (
              <DefectView
                key={d.id}
                defect={d}
                imageUrl={sharedPhotoUrl(id, d.photo)}
                actions={
                  <>
                    {d.afterPhoto && <FixProof defect={d} afterSrc={sharedPhotoUrl(id, d.afterPhoto)} />}
                    {d.status === "pending_review" && (
                      <p className="muted small">Sent. Waiting for the owner to check your photo.</p>
                    )}
                    {d.status === "open" && <AfterUpload token={id} defect={d} onUpdated={replaceDefect} />}
                  </>
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>,
  );
}
