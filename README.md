# Mridul Portfolio

Photography/videography portfolio on Cloudflare Workers (Next.js + OpenNext). Start with `CLAUDE.md` and `docs/architecture.md`; full spec in `docs/spec.md`.

## Fresh checkout

```bash
npm install
npm run db:migrate:local        # create the local D1 tables (.wrangler/state)
```

Then choose one:

- **Empty site:** nothing more. Sign in to the admin at `/admin` (set `ADMIN_DEV_EMAIL` in `.dev.vars`; it works only on localhost) and add projects and photos.
- **Sample site:** load the sample projects and their photos:

  ```bash
  npm run db:seed:local                                    # sample projects, categories, settings, reviews (replaces all local rows)
  npm run samples -- <folder-of-the-original-sample-jpgs>  # macOS only: writes sample-media/ (gitignored) and src/lib/sample-manifest.json
  npm run media:samples:local                              # copies sample-media/ into the local photo bucket
  ```

  `samples` needs the same original photos the sample projects were made from. It also rewrites the tracked `src/lib/sample-manifest.json`, so check `git diff` afterwards.

## Run

```bash
npm run dev        # Node, http://localhost:3000
npm run preview    # Workers runtime, http://localhost:8787
```

## Deploy

`npm run deploy` first checks that the remote D1 has no migrations waiting, and stops if it does. Apply them with `npx wrangler d1 migrations apply DB --remote`. Never run the seed against the remote database: it replaces everything.
