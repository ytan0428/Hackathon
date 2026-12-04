# DefectAI | Person C implementation

Merge this patch into the existing team repository. It is NOT a standalone Next.js app. No existing database schema, migration, frontend, or AI code needs to be replaced. The supplied files do not include the existing API route implementations, full layout/CSS or original repository structure; keep those from your team's repo.

## 1. Local database (from the real project root)

Create a separate Git branch after pulling the team's latest changes. If `.env` does not already exist, copy `.env.example` to `.env`. Use `DATABASE_URL="file:./dev.db"` and `AI_PROVIDER=mock` for local testing, and leave your team's real AI config intact if it is already working. Never commit `.env`. Ensure the original `prisma/migrations/<timestamp>_init/migration.sql` and `migration_lock.toml` are present in their original paths.

```sh
git status
git switch -c person-c-pdf-deploy
# only if .env is absent:
[ -f .env ] || cp .env.example .env
npm ci
npx prisma migrate deploy
npx prisma generate
```

If `dotenv/config` cannot be resolved, install `dotenv@16.6.1` directly. The provided lockfile already has this version transitively. Never reset a database containing real records.

## 2. Merge the generated files

Copy `src/lib/pdf.ts`, `src/app/api/inspections/[id]/pdf/route.ts`, and the two files in `scripts/` into the matching folders of your project. If any already exist, review the diff first. In your existing `src/lib/storage.ts`, change ONLY this line (the included storage.ts is a reference replacement based on the uploaded original):

```ts
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
```

Install the image conversion library as a direct dependency (the supplied lockfile already contains these versions transitively):

```sh
npm install sharp@0.35.6 dotenv@16.6.1
```

If your teammates have updated the lockfile, agree on the version first. `pdf-lib` is already declared. Commit the updated package.json and package-lock.json together. The implementation uses built-in Latin fonts for the MVP: non-supported characters (including Chinese) become `?` in the PDF, and a note is added. The original data is not changed. Full Unicode requires embedding suitable licensed fonts with fontkit.

## 3. Test before deploying

```sh
npx tsx scripts/test-database.ts
npx tsx scripts/test-pdf.ts /tmp/defectai-sample.pdf
npm run test:backend
npm run build
npm run dev
```

The database test runs migrations against an isolated temporary database and performs Prisma create/read/update/delete. The PDF test uses generated images in a temporary directory, tests pagination, missing photos, and empty reports. Inspect the sample PDF visually; the test only checks that it parses and has pages. Then use http://localhost:3000 to create an inspection with photos from multiple rooms, save it, and click Download PDF. Try changing status and downloading again. Check that the API returns 404 for a missing inspection ID. The frontend already points to `/api/inspections/{id}/pdf`, so do not modify it.

## 4. Railway hosting (proposed choice; coordinate with team)

The included Dockerfile is optional if your team already has a deployment configuration. If using it, copy Dockerfile and .dockerignore to the root (merge any existing .dockerignore). It uses Node 22 and retains the Prisma CLI at runtime. It builds with a dummy database URL; it does not migrate during build. If any existing page queries the database at build time, make that page dynamic in coordination with its owner.

1. Push the branch, open a PR and merge once reviewed. Ensure the existing `.gitignore` is named correctly and excludes `.env`, uploads, and local DB files. Do not add private inspection data.
2. On Railway, create a project and a service from the team's GitHub repository. Select the branch with the merged changes. Confirm current plan costs and volume availability.
3. Add one persistent volume to the app service, mounted at `/data` (not a separate database service). Keep one replica for SQLite.
4. Add service variables (no quotes in Railway UI):

```
DATABASE_URL=file:/data/defectai.db
UPLOAD_DIR=/data/uploads
AI_PROVIDER=mock
```

5. Let the Dockerfile supply the build and start commands. If using Railway's default builder instead, ensure dev dependencies/Prisma CLI are available at runtime, then set Build Command `npm run build` and Start Command `npx --no-install prisma migrate deploy && npm run start -- --hostname 0.0.0.0`. Do not put migrations in Railway's pre-deploy command: the volume is not mounted there.
6. Deploy and check logs. Generate the public domain under Networking, if the team accepts the access risk. Railway sets PORT automatically; Next.js uses it. Use the real AI provider variables from Person A when ready, and remove unused mock values. Never expose real keys in Git or screenshots.
7. Create a synthetic test inspection and save photos. Download a PDF. Redeploy and confirm that the same record, photo and PDF are still available. Volume starts empty; existing local data is not automatically transferred.

**Security:** The current app has no login, public read/write/delete APIs and a contractor URL based on the inspection ID. Do not claim private or read-only access. Use only authorised, non-sensitive demo data on a publicly accessible instance, or place the entire app behind access control before using private property information. Do not treat a random ID as sufficient access control. Remove public access if no longer needed. Deleted inspections leave orphaned photos; cleanup is not implemented here.

## 5. Suggested commits

- `feat: generate inspection PDF reports with defect photos`
- `test: add database and PDF smoke tests`
- `chore: configure persistent uploads and deployment`

Review `git diff` and stage specific files rather than accidentally committing secrets. Coordinate with Person A on storage.ts. Update BACKEND.md to document `GET /api/inspections/:id/pdf` (returns application/pdf, or JSON error with 404/500). Do not replace team documentation without review.

## Verification scope

The original SQL migration was exercised in an isolated SQLite database in the assistant environment. Generated TypeScript was syntax-checked, not full type-checked. The environment could not resolve npm's registry, so package installation, PDF rendering, Prisma/Next integration, Docker build and Railway deployment have not been executed here. Run the tests above in your actual project. The exact original API route code and installed Next.js bundled documentation were not supplied; the route uses the documented Next.js 16 async params convention.

References: https://nextjs.org/docs/app/api-reference/file-conventions/route ; https://docs.railway.com/volumes ; https://pdf-lib.js.org/docs/api/classes/pdfdocument
