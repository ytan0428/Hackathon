"use client";

import { useId } from "react";
import { CATEGORIES, ROOMS, SEVERITIES, type Category, type Severity } from "@/lib/constants";
import { CATEGORY_LABELS, SEVERITY_LABELS } from "@/lib/api";

export type DefectFormValue = {
  category: Category;
  severity: Severity;
  title: string;
  description: string;
  recommendation: string;
  room?: string;
};

export function RoomSelect({
  value,
  onChange,
  label = "Room",
}: {
  value: string;
  onChange: (room: string) => void;
  label?: string;
}) {
  const id = useId();
  const options: readonly string[] = value && !(ROOMS as readonly string[]).includes(value) ? [value, ...ROOMS] : ROOMS;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a room</option>
        {options.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The editable fields of one defect. Used on the review screen and when editing a saved defect. */
export function DefectFields({
  value,
  onChange,
  showRoom = false,
}: {
  value: DefectFormValue;
  onChange: (patch: Partial<DefectFormValue>) => void;
  showRoom?: boolean;
}) {
  const uid = useId();
  return (
    <div className="stack-sm">
      <div className="field">
        <label htmlFor={`${uid}-title`}>What is the defect?</label>
        <input
          id={`${uid}-title`}
          className="input"
          value={value.title}
          maxLength={120}
          placeholder="e.g. Crack above the window"
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </div>

      <div className="field">
        <span className="label" id={`${uid}-sev`}>
          Severity
        </span>
        <div className="seg" role="radiogroup" aria-labelledby={`${uid}-sev`}>
          {SEVERITIES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              data-sev={s}
              aria-checked={value.severity === s}
              onClick={() => onChange({ severity: s })}
            >
              {SEVERITY_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor={`${uid}-cat`}>Type</label>
          <select
            id={`${uid}-cat`}
            className="select"
            value={value.category}
            onChange={(e) => onChange({ category: e.target.value as Category })}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        {showRoom && <RoomSelect value={value.room ?? ""} onChange={(room) => onChange({ room })} />}
      </div>

      <div className="field">
        <label htmlFor={`${uid}-desc`}>
          Details <span className="hint">(what you can see and where)</span>
        </label>
        <textarea
          id={`${uid}-desc`}
          className="textarea"
          value={value.description}
          maxLength={600}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      <div className="field">
        <label htmlFor={`${uid}-rec`}>
          What the contractor should do <span className="hint">(optional)</span>
        </label>
        <textarea
          id={`${uid}-rec`}
          className="textarea"
          value={value.recommendation}
          maxLength={300}
          onChange={(e) => onChange({ recommendation: e.target.value })}
        />
      </div>
    </div>
  );
}
