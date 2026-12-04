"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Category, Severity } from "@/lib/constants";
import { analyzePhoto, createInspection, errorMessage, toCategory, type Suggestion } from "@/lib/api";
import { prepareImage } from "@/lib/image";
import { DefectFields, RoomSelect, type DefectFormValue } from "@/components/DefectFields";

type Draft = DefectFormValue & { key: string; fromAi: boolean };

type PhotoItem = {
  key: string;
  file: File;
  preview: string;
  photo: string | null; // filename returned by /api/analyze
  state: "analyzing" | "ready" | "failed";
  message?: string;
  room: string;
  drafts: Draft[];
};

const uid = () => Math.random().toString(36).slice(2, 10);

const blankDraft = (): Draft => ({
  key: uid(),
  category: "other" as Category,
  severity: "medium" as Severity,
  title: "",
  description: "",
  recommendation: "",
  fromAi: false,
});

const fromSuggestion = (s: Suggestion): Draft => ({
  key: uid(),
  category: toCategory(s.category),
  severity: s.severity,
  title: s.title,
  description: s.description,
  recommendation: s.recommendation ?? "",
  fromAi: true,
});

export default function NewInspectionPage() {
  const router = useRouter();
  const [propertyName, setPropertyName] = useState("");
  const [address, setAddress] = useState("");
  const [inspector, setInspector] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<PhotoItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const queue = useRef<Promise<void>>(Promise.resolve());
  const itemsRef = useRef<PhotoItem[]>([]);
  const saved = useRef(false);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Free the preview images when leaving the page.
  useEffect(() => {
    return () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview));
  }, []);

  // Warn before closing the tab if there is unsaved work.
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (itemsRef.current.length > 0 && !saved.current) e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const patchItem = useCallback((key: string, fn: (item: PhotoItem) => PhotoItem) => {
    setItems((prev) => prev.map((i) => (i.key === key ? fn(i) : i)));
  }, []);

  // Photos are analysed one at a time so the AI is not hit with a burst of requests.
  const runAnalysis = useCallback(
    (key: string, file: File) => {
      queue.current = queue.current.then(async () => {
        try {
          const prepared = await prepareImage(file);
          const res = await analyzePhoto(prepared);
          const drafts = res.defects.map(fromSuggestion);
          patchItem(key, (i) => ({
            ...i,
            state: "ready",
            photo: res.photo,
            drafts: drafts.length ? drafts : [blankDraft()],
            message: drafts.length
              ? undefined
              : (res.aiError ?? "The AI did not find a defect in this photo. Describe it yourself, or remove the photo."),
          }));
        } catch (e) {
          patchItem(key, (i) => ({ ...i, state: "failed", message: errorMessage(e) }));
        }
      });
    },
    [patchItem],
  );

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const fresh: PhotoItem[] = Array.from(list).map((file) => ({
      key: uid(),
      file,
      preview: URL.createObjectURL(file),
      photo: null,
      state: "analyzing",
      room: "",
      drafts: [],
    }));
    // New photos start in the same room as the previous one: inspectors shoot room by room.
    setItems((prev) => {
      const room = prev.length ? prev[prev.length - 1].room : "";
      return [...prev, ...fresh.map((f) => ({ ...f, room }))];
    });
    fresh.forEach((f) => runAnalysis(f.key, f.file));
  }

  function retry(item: PhotoItem) {
    patchItem(item.key, (i) => ({ ...i, state: "analyzing", message: undefined }));
    runAnalysis(item.key, item.file);
  }

  function removePhoto(item: PhotoItem) {
    URL.revokeObjectURL(item.preview);
    setItems((prev) => prev.filter((i) => i.key !== item.key));
  }

  function patchDraft(itemKey: string, draftKey: string, patch: Partial<Draft>) {
    patchItem(itemKey, (i) => ({
      ...i,
      drafts: i.drafts.map((d) => (d.key === draftKey ? { ...d, ...patch } : d)),
    }));
  }

  function removeDraft(item: PhotoItem, draftKey: string) {
    if (item.drafts.length <= 1) return removePhoto(item);
    patchItem(item.key, (i) => ({ ...i, drafts: i.drafts.filter((d) => d.key !== draftKey) }));
  }

  const blocker = (() => {
    if (!propertyName.trim()) return "Add the property name.";
    if (items.length === 0) return "Add at least one photo.";
    if (items.some((i) => i.state === "analyzing")) return "Waiting for the photos to finish analysing.";
    if (items.some((i) => i.state === "failed")) return "Retry or remove the photo that failed.";
    if (items.some((i) => !i.room)) return "Choose a room for every photo.";
    if (items.some((i) => i.drafts.some((d) => !d.title.trim()))) return "Give every defect a title.";
    return null;
  })();

  const defectCount = items.reduce((n, i) => n + i.drafts.length, 0);

  async function save() {
    if (blocker || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const created = await createInspection({
        propertyName: propertyName.trim(),
        address: address.trim() || undefined,
        inspector: inspector.trim() || undefined,
        notes: notes.trim() || undefined,
        defects: items.flatMap((i) =>
          i.drafts.map((d) => ({
            photo: i.photo as string,
            category: d.category,
            severity: d.severity,
            title: d.title.trim(),
            description: d.description.trim(),
            room: i.room,
            recommendation: d.recommendation.trim() || undefined,
          })),
        ),
      });
      saved.current = true;
      router.push(`/inspections/${created.id}`);
    } catch (e) {
      setSaveError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <h1>New inspection</h1>

      <section className="panel stack-sm" aria-labelledby="prop-h">
        <h2 id="prop-h">Property</h2>
        <div className="field">
          <label htmlFor="prop-name">Property name</label>
          <input
            id="prop-name"
            className="input"
            value={propertyName}
            maxLength={120}
            placeholder="e.g. Unit B-12-03, Residensi Harmoni"
            onChange={(e) => setPropertyName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="prop-addr">
            Address <span className="hint">(optional)</span>
          </label>
          <input
            id="prop-addr"
            className="input"
            value={address}
            maxLength={200}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
        <details className="more">
          <summary>More details</summary>
          <div className="stack-sm">
            <div className="field">
              <label htmlFor="prop-insp">Inspector</label>
              <input
                id="prop-insp"
                className="input"
                value={inspector}
                maxLength={80}
                onChange={(e) => setInspector(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="prop-notes">Notes</label>
              <textarea
                id="prop-notes"
                className="textarea"
                value={notes}
                maxLength={1000}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </details>
      </section>

      <section className="stack-sm" aria-labelledby="photos-h">
        <h2 id="photos-h">Photos</h2>
        <p className="muted small">
          Add one photo per defect area. The AI suggests what it sees; you confirm or change every detail before saving.
        </p>
        <div className="row">
          <label className="btn btn-primary">
            Take photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <label className="btn btn-quiet">
            Choose from gallery
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </section>

      {items.map((item, idx) => (
        <section key={item.key} className="panel stack-sm" aria-label={`Photo ${idx + 1}`}>
          <div className="row-between">
            <h2>Photo {idx + 1}</h2>
            <button className="btn btn-sm btn-danger" onClick={() => removePhoto(item)}>
              Remove photo
            </button>
          </div>

          <div className="group-photo">
            <img src={item.preview} alt={`Photo ${idx + 1} of the property`} />
            {item.state === "analyzing" && <div className="scan">Analysing photo…</div>}
          </div>

          {item.state === "failed" && (
            <div className="banner banner-error stack-sm" role="alert">
              <p>{item.message}</p>
              <div>
                <button className="btn btn-sm" onClick={() => retry(item)}>
                  Try again
                </button>
              </div>
            </div>
          )}

          {item.state === "ready" && (
            <>
              {item.message && (
                <div className="banner banner-info" role="status">
                  {item.message}
                </div>
              )}
              <RoomSelect value={item.room} onChange={(room) => patchItem(item.key, (i) => ({ ...i, room }))} />

              {item.drafts.map((d, di) => (
                <div key={d.key} className="defect" data-sev={d.severity}>
                  <div className="tape" aria-hidden="true" />
                  <div className="defect-body">
                    <div className="row-between">
                      <h3>Defect {di + 1}</h3>
                      {d.fromAi && <span className="ai-tag">AI suggestion. Please check.</span>}
                    </div>
                    <DefectFields value={d} onChange={(patch) => patchDraft(item.key, d.key, patch)} />
                    <div>
                      <button className="btn btn-sm btn-danger" onClick={() => removeDraft(item, d.key)}>
                        {item.drafts.length <= 1 ? "Remove defect and photo" : "Remove defect"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <div>
                <button
                  className="btn btn-sm btn-quiet"
                  onClick={() => patchItem(item.key, (i) => ({ ...i, drafts: [...i.drafts, blankDraft()] }))}
                >
                  Add another defect in this photo
                </button>
              </div>
            </>
          )}
        </section>
      ))}

      {saveError && (
        <div className="banner banner-error" role="alert">
          {saveError}
        </div>
      )}

      <div className="savebar">
        <div className="savebar-inner">
          <span className="small" role="status">
            {blocker ?? `${defectCount} ${defectCount === 1 ? "defect" : "defects"} ready to save`}
          </span>
          <button className="btn btn-primary" onClick={save} disabled={Boolean(blocker) || saving}>
            {saving ? "Saving…" : "Save inspection"}
          </button>
        </div>
      </div>
    </div>
  );
}
