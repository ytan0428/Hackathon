"use client";

import { useState } from "react";
import { prepareImage } from "@/lib/image";
import { errorMessage, submitAfterPhoto, type Defect } from "@/lib/api";

/** Contractor button: take or choose a photo of the finished repair and send it for checking. */
export function AfterUpload({
  token,
  defect,
  onUpdated,
}: {
  token: string;
  defect: Defect;
  onUpdated: (d: Defect) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onUpdated(await submitAfterPhoto(token, defect.id, await prepareImage(file)));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-sm">
      <label className={`btn btn-primary btn-sm${busy ? " is-busy" : ""}`} aria-disabled={busy}>
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {busy ? "Checking your photo…" : defect.reviewNote ? "Upload a new photo of the repair" : "Take a photo of the finished repair"}
      </label>
      {error && (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
