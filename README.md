# DefectAI — Smart Property Inspection

AI-powered property inspection platform: upload defect photos, get instant AI
assessments (classification, severity, causes, recommendations, cost
estimates), and generate professional PDF reports.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind CSS)
- **Google Gemini** multimodal vision (`gemini-1.5-flash`) with strict JSON schema validation
- **SQLite + Prisma** for inspections, defects, photos
- **iron-session** cookie auth (bcrypt-hashed passwords)
- **pdf-lib** server-side PDF reports with embedded photos

## Setup

```bash
npm install
cp .env.example .env   # then fill in your keys
npx prisma migrate dev
npm run dev            # http://localhost:3000
```

### Environment variables (`.env`)

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Free key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `SESSION_SECRET` | Any random string ≥ 32 characters |
| `DATABASE_URL` | SQLite path (default provided) |

## User journey

1. **Register / sign in** — sessions via encrypted httpOnly cookie
2. **New Inspection** — upload 1–6 photos (JPEG/PNG/WebP, ≤ 8 MB) + property details
3. **AI analysis** — Gemini returns a validated JSON assessment (multi-defect)
4. **Review & edit** — fix titles/costs, remove false positives, then save
5. **Dashboard & detail** — inspection history, severity badges, cost totals
6. **PDF report** — branded, paginated, photos embedded, severity-coded defect register

## Security notes

- API key is server-only; never shipped to the client
- All API routes are session-guarded; inspections are scoped per user
- Uploads validated by MIME type + size; filenames are UUID-randomized and
  path-traversal checked; photo serving requires ownership

## Project layout

```
src/
  app/
    api/analyze/           POST — photo upload + Gemini analysis
    api/auth/*             register / login / logout
    api/inspections/       save / list / delete / report (PDF)
    api/photos/[filename]  ownership-checked photo serving
    dashboard, login, register, inspections/*
  components/              forms, navbar, severity badge
  lib/
    ai.ts                  Gemini engine: prompt, JSON repair, Zod validation
    db.ts                  Prisma singleton
    session.ts             iron-session config
    storage.ts             upload validation + disk storage
prisma/schema.prisma       User / Inspection / Photo / Defect
uploads/                   uploaded photos (git-ignored)
```
