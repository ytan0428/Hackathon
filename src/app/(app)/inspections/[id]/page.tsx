"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { format } from "date-fns";
import { ROOMS } from "@/lib/constants";
import {
  createContractorLink,
  deleteDefect,
  deleteInspection,
  errorMessage,
  getInspection,
  groupByRoom,
  pdfUrl,
  photoUrl,
  reviewDefect,
  shareUrl,
  updateDefect,
  type Defect,
  type Inspection,
} from "@/lib/api";
import { DefectFields, type DefectFormValue } from "@/components/DefectFields";
import { DefectView } from "@/components/DefectView";
import { FixProof } from "@/components/FixProof";

export default function InspectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Inspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<{ id: string; form: DefectFormValue } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    getInspection(id)
      .then((d) => !ignore && setData(d))
      .catch((e) => !ignore && setError(errorMessage(e)));
    return () => {
      ignore = true;
    };
  }, [id, attempt]);

  function replaceDefect(updated: Defect) {
    setData((d) => (d ? { ...d, defects: d.defects.map((x) => (x.id === updated.id ? updated : x)) } : d));
  }

  async function run(defectId: string, task: () => Promise<void>) {
    setBusy(defectId);
    setNotice(null);
    try {
      await task();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const toggleStatus = (d: Defect) =>
    run(d.id, async () => replaceDefect(await updateDefect(d.id, { status: d.status === "open" ? "fixed" : "open" })));

  const review = (d: Defect, decision: "approve" | "reject") => {
    let note: string | undefined;
    if (decision === "reject") {
      const answer = window.prompt("Why is it not fixed? The contractor will see this (optional):", "");
      if (answer === null) return; // cancelled
      note = answer.trim() || undefined;
    }
    return run(d.id, async () => replaceDefect(await reviewDefect(d.id, decision, note)));
  };

  const saveEdit = () =>
    editing &&
    run(editing.id, async () => {
      const f = editing.form;
      if (!f.title.trim()) throw new Error("Give the defect a title.");
      if (!f.room) throw new Error("Choose a room.");
      replaceDefect(
        await updateDefect(editing.id, {
          category: f.category,
          severity: f.severity,
          title: f.title.trim(),
          description: f.description.trim(),
          room: f.room,
          recommendation: f.recommendation.trim() || null,
        }),
      );
      setEditing(null);
    });

  const removeDefect = (d: Defect) => {
    if (!window.confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
    run(d.id, async () => {
      await deleteDefect(d.id);
      setData((cur) => (cur ? { ...cur, defects: cur.defects.filter((x) => x.id !== d.id) } : cur));
    });
  };

  const contractorHref = (d: Defect) => {
    const qs = new URLSearchParams({
      defectId: d.id,
      category: d.category,
      severity: d.severity,
      title: d.title,
      description: d.description,
      room: d.room,
      inspectionId: d.inspectionId,
    });
    return `/defects/${d.id}/contractors?${qs.toString()}`;
  };

  async function removeInspection() {
    if (!data || !window.confirm(`Delete the inspection "${data.propertyName}" and all its defects?`)) return;
    try {
      await deleteInspection(data.id);
      router.push("/");
    } catch (e) {
      setNotice(errorMessage(e));
    }
  }
  
  async function copyLink() {
    setNotice(null);

    try {
      const { token } = await createContractorLink(id);
      const link = shareUrl(token);

      try {
        await navigator.clipboard.writeText(link);

        setNotice(
          "Contractor link copied. Anyone with this link can view the inspection and update defect status for 7 days."
        );
      } catch {
        window.prompt("Copy this contractor link:", link);
      }
    } catch (err) {
      setNotice(errorMessage(err));
    }
  }


  if (error)
    return (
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
      </div>
    );
  if (!data) return <p className="muted">Loading inspection…</p>;

  const total = data.defects.length;
  const fixed = data.defects.filter((d) => d.status === "fixed").length;
  const count = (s: string) => data.defects.filter((d) => d.severity === s).length;
  const groups = groupByRoom(data.defects, ROOMS);

  return (
    <div className="stack">
      <div className="stack-sm">
        <div className="row-between">
          <h1>{data.propertyName}</h1>
          <div className="row">
            <a className="btn btn-primary" href={pdfUrl(data.id)} target="_blank" rel="noreferrer">
              Download PDF
            </a>
            <button className="btn" onClick={copyLink}>
              Copy contractor link
            </button>
          </div>
        </div>
        <p className="muted small">
          {[data.address, data.inspector && `Inspector: ${data.inspector}`, format(new Date(data.createdAt), "d MMM yyyy")]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {data.notes && <p>{data.notes}</p>}
      </div>

      {notice && (
        <div className="banner banner-info" role="status">
          {notice}
        </div>
      )}

      <section className="panel stack-sm" aria-label="Progress">
        <div className="row">
          <strong>
            {fixed} of {total} fixed
          </strong>
          {count("high") > 0 && <span className="pill pill-high">{count("high")} high</span>}
          {count("medium") > 0 && <span className="pill pill-medium">{count("medium")} medium</span>}
          {count("low") > 0 && <span className="pill pill-low">{count("low")} low</span>}
        </div>
        <div className="progress" aria-hidden="true">
          <div style={{ width: total ? `${(fixed / total) * 100}%` : "0%" }} />
        </div>
      </section>

      {total === 0 && (
        <div className="panel empty">
          <h2>No defects in this inspection</h2>
        </div>
      )}

      {groups.map(([room, defects]) => (
        <section key={room} aria-label={room}>
          <div className="room-heading">
            <h2>{room}</h2>
            <span>
              {defects.length} {defects.length === 1 ? "defect" : "defects"}
            </span>
          </div>
          <div className="stack-sm">
            {defects.map((d) =>
              editing?.id === d.id ? (
                <div key={d.id} className="defect" data-sev={editing.form.severity}>
                  <div className="tape" aria-hidden="true" />
                  <div className="defect-body">
                    <h3>Edit defect</h3>
                    <DefectFields
                      showRoom
                      value={editing.form}
                      onChange={(patch) => setEditing({ id: d.id, form: { ...editing.form, ...patch } })}
                    />
                    <div className="row">
                      <button className="btn btn-primary btn-sm" onClick={saveEdit} disabled={busy === d.id}>
                        {busy === d.id ? "Saving…" : "Save changes"}
                      </button>
                      <button className="btn btn-sm" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <DefectView
                  key={d.id}
                  defect={d}
                  actions={
                    <>
                    {d.afterPhoto && <FixProof defect={d} afterSrc={photoUrl(d.afterPhoto)} />}
                    {d.status === "pending_review" && (
                      <div className="row">
                        <button className="btn btn-primary btn-sm" onClick={() => review(d, "approve")} disabled={busy === d.id}>
                          Approve: it is fixed
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => review(d, "reject")} disabled={busy === d.id}>
                          Reject: not fixed
                        </button>
                      </div>
                    )}
                    <div className="row">
                      {d.status !== "pending_review" && (
                        <button className="btn btn-sm" onClick={() => toggleStatus(d)} disabled={busy === d.id}>
                          {d.status === "open" ? "Mark as fixed" : "Reopen"}
                        </button>
                      )}
                      <Link className="btn btn-sm btn-quiet" href={contractorHref(d)}>
                        Find Contractor
                      </Link>
                      <button
                        className="btn btn-sm btn-quiet"
                        onClick={() =>
                          setEditing({
                            id: d.id,
                            form: {
                              category: d.category,
                              severity: d.severity,
                              title: d.title,
                              description: d.description,
                              recommendation: d.recommendation ?? "",
                              room: d.room,
                            },
                          })
                        }
                      >
                        Edit
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => removeDefect(d)} disabled={busy === d.id}>
                        Delete
                      </button>
                    </div>
                    </>
                  }
                />
              ),
            )}
          </div>
        </section>
      ))}

      <div>
        <button className="btn btn-danger btn-sm" onClick={removeInspection}>
          Delete this inspection
        </button>
      </div>
    </div>
  );
}
