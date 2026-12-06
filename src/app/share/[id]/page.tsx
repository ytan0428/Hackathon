"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { ROOMS } from "@/lib/constants";
import {
  errorMessage,
  getSharedInspection,
  groupByRoom,
  updateSharedDefect,
  sharedPhotoUrl,
  type Defect,
  type SharedInspection,
} from "@/lib/api";
import { DefectView } from "@/components/DefectView";

/** Public contractor page: read-only, plus a tick box per defect. No login. */
export default function SharedInspectionPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<SharedInspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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

  function setStatus(defectId: string, status: Defect["status"]) {
    setData((d) => (d ? { ...d, defects: d.defects.map((x) => (x.id === defectId ? { ...x, status } : x)) } : d));
  }

  async function toggle(d: Defect) {
    const next = d.status === "open" ? "fixed" : "open";
    setNotice(null);
    setStatus(d.id, next); // show the tick straight away
    try {
      await updateSharedDefect(id, d.id, next);
    } catch (e) {
      setStatus(d.id, d.status); // put it back if saving failed
      setNotice(`Could not save that change. ${errorMessage(e)}`);
    }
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
  const groups = groupByRoom(data.defects, ROOMS);

  return shell(
    <div className="stack">
      <div className="stack-sm">
        <h1>{data.propertyName}</h1>
        <p className="muted small">
          {[data.address, format(new Date(data.createdAt), "d MMM yyyy")].filter(Boolean).join(" · ")}
        </p>
        <p>Tick each defect once it is fixed. Tap a photo to see it full size.</p>
      </div>

      {notice && (
        <div className="banner banner-error" role="alert">
          {notice}
        </div>
      )}

      <section className="panel stack-sm" aria-label="Progress">
        <strong>
          {fixed} of {total} fixed
        </strong>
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
                  <label className="check">
                    <input type="checkbox" checked={d.status === "fixed"} onChange={() => toggle(d)} />
                    Fixed
                  </label>
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>,
  );
}
