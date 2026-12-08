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

## Contact

In Admin → Settings, set the public contact email, WhatsApp number and booking URL you want visitors to use. The enquiry form also needs Cloudflare Email Routing, the `SEND_EMAIL` binding, a verified destination in `CONTACT_TO_EMAIL` and a sender on your enabled domain in `CONTACT_FROM_EMAIL`. Set those Worker variables in your deployment configuration. The checked-in values are empty. The public email link works independently of the form.

## Deploy

`npm run deploy` first checks that the remote D1 has no migrations waiting, and stops if it does. Apply them with `npx wrangler d1 migrations apply DB --remote`. Never run the seed against the remote database: it replaces everything.

Migration `0003_media_cleanup.sql` must be applied before deploying the photo cleanup Worker. It tracks new uploads and later deletions. The scheduled handler retries due keys every ten minutes and leaves photos still used by projects or settings in place.
