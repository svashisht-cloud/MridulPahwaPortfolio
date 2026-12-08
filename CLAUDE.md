Photography/videography portfolio with an admin dashboard, built with Next.js on Cloudflare Workers (OpenNext) and running entirely on Cloudflare's free plans.

@docs/architecture.md
@AGENTS.md

The full build spec is in `docs/spec.md` (read the relevant section only when needed). Decisions log: `docs/decisions.md`.

## Commands

| Task | Command |
| --- | --- |
| Dev server (Node, http://localhost:3000) | `npm run dev` |
| Preview on the Workers runtime (http://localhost:8787) | `npm run preview` |
| Deploy | automatic on every merge to `main` (`.github/workflows/deploy.yml`); by hand: `npm run deploy` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Unit tests (vitest) | `npm test` |
| Worker size (gzip) | `npx opennextjs-cloudflare build && npx wrangler deploy --dry-run` |
| Regenerate sample images | `npm run samples -- <folder-of-originals>` (writes `sample-media/`) |
| Load sample images into local R2 | `npm run media:samples:local` (add `-- --remote` for the real bucket, with approval) |
| Local data (D1) | `npm run db:migrate:local && npm run db:seed:local` |

## Working rules

- Plan before coding. Get approval before anything that touches data (schema, D1, R2), auth, or dependencies. Ask before adding any package.
- Don't read the whole codebase. Start from the directory map in `docs/architecture.md` and open only what the task needs.
- At the end of every task:
  - Update `docs/architecture.md` so it describes the current state. Edit it in place: it says what IS, not a history.
  - Add one dated line per decision to `docs/decisions.md` (`YYYY-MM-DD — decision — why`). It is append-only.
- For Next.js APIs, read the version-matched docs in `node_modules/next/dist/docs/` instead of relying on memory.

## Hard constraints (Cloudflare free plan)

- **Worker bundle under 3 MB compressed.** No heavy dependencies; never the AWS SDK (uploads go through R2 bindings, so no S3 signing is needed). Check the gzip size after any dependency change.
- **10 ms CPU per request.** Public pages must be static or cached: no per-request rendering work on public routes. Uploads and `/media/*` stay in `worker.ts` (streamed, before Next); the admin is a static shell plus small JSON routes.
- **Admin security:** every `/api/admin/*` handler starts with `adminContext()` (Access JWT check), even though `worker.ts` checks too. `ADMIN_DEV_EMAIL` works only on localhost and must never be set in production.
- **Images come in exactly two widths, 1200 and 2560**, always built through `imageUrl()` / `buildSrcSet()` in `src/lib/images.ts`.
  - The admin's browser makes both copies at upload and only those exist in R2: a third width would need every photo re-processed. Don't add Cloudflare resizing (`/cdn-cgi/image/`, the Images binding).
  - Originals live in the private `ORIGINALS_BUCKET` and are never served.
  - Never use `next/image`.
  - Every `<img>` sets `width` and `height`.
