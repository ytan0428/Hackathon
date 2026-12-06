# DefectAI backend - API for the frontend (Person B)

No login. All routes return JSON. Errors look like `{ "error": "message" }`.

## Flow
1. For each photo: `POST /api/analyze` -> AI suggestion + saved photo filename
2. User reviews/edits suggestions, picks a room for each
3. `POST /api/inspections` once, with everything -> saved
4. Show photos with `<img src="/api/photos/<filename>">`

## Routes
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/analyze` | multipart, field `photo` (jpg/png/webp, <= 8 MB) | `{ photo, defects: [{category, severity, title, description, recommendation}], aiError? }` |
| POST | `/api/inspections` | JSON `{ propertyName, address?, inspector?, notes?, defects: [{photo, category, severity, title, description, room, recommendation?}] }` | created inspection (201) |
| GET | `/api/inspections` | - | list, each with `counts: {total, open, high, medium, low}` |
| GET | `/api/inspections/:id` | - | inspection + defects (sorted by room) |
| DELETE | `/api/inspections/:id` | - | `{ ok: true }` |
| POST | `/api/inspections/:id/defects` | one defect (same shape as above) | defect (201) |
| PATCH | `/api/defects/:id` | any of: category, severity, title, description, room, recommendation, status | updated defect |
| DELETE | `/api/defects/:id` | - | `{ ok: true }` |
| GET | `/api/photos/:filename` | - | the image |

`/api/analyze` never fails because of the AI: if the AI errors, you get `defects: []` plus `aiError`, and the photo is still saved - show a blank form so the user can type it in.

Allowed values live in `src/lib/constants.ts` (CATEGORIES, SEVERITIES, STATUSES, ROOMS).

## Setup
```bash
npm install                 # also runs prisma generate
npx prisma migrate dev --name init
npm run dev
npm run test:backend        # tests with fake AI servers, no key needed
```

## Choosing the AI (in .env, never commit it)
- `AI_PROVIDER=mock` - fake reply, no key. Use this while building the UI.
- `AI_PROVIDER=anthropic` + `AI_BASE_URL=https://api.ilmu.ai/anthropic` + `AI_API_KEY` + `AI_MODEL` - **ILMUcode** (Anthropic-style API; the model must accept images).
- `AI_PROVIDER=openai` + `AI_BASE_URL` (without /chat/completions) + `AI_API_KEY` + `AI_MODEL` - any OpenAI-style vision API.
- `AI_PROVIDER=gemini` + `AI_API_KEY` + `AI_MODEL` (current model name from Google AI Studio).

## Known limits
- Photos are saved in `uploads/` on disk and the DB is SQLite: fine locally, but needs a host with a persistent disk (or Postgres + cloud storage) for the live link.
- Deleting a defect/inspection leaves the photo file on disk.

## Repair verification (after photos)

Contractors can no longer tick "fixed". Status flow: `open` -> `pending_review` -> `fixed` (or back to `open`).

1. Contractor opens the share link and uploads an after photo: `POST /api/share/:token/defects/:defectId/after` (multipart `photo`). Only allowed while the defect is `open`.
2. `verifyFix()` in `src/lib/ai.ts` sends the BEFORE and AFTER photos to the AI and gets `fixed | not_fixed | unclear` plus a short reason. It never throws: on any AI failure the verdict is `unclear` and the owner decides by eye. The AI never changes the status by itself.
3. The owner sees both photos and the AI opinion on the inspection page and clicks Approve or Reject: `POST /api/defects/:id/review` `{decision, note?}`. Approve -> `fixed`. Reject -> `open` with `reviewNote`, which the contractor sees.
4. Reopening a defect (owner PATCH status `open`) clears the old after photo and AI result.

New nullable columns on `Defect`: `afterPhoto`, `aiVerdict`, `aiNote`, `afterSubmittedAt`, `reviewNote` (migration `20261206100000_add_fix_verification`, additive). Tests: `npm run test:verify`.
