# Decisions

Append-only. One line per decision: `YYYY-MM-DD — decision — why`.

- 2026-12-04 — Run everything on Cloudflare free plans: Workers (Next.js via OpenNext), D1, R2, image transformations, Access — $0/month plus the domain; every service has a $0–5 path if a limit is hit.
- 2026-12-04 — D1 for data and Cloudflare Access for admin login, with the Worker verifying the Access JWT itself (`jose`) — no login screens to build, and Cloudflare's docs require the Worker to validate the token.
- 2026-12-04 — Originals in R2, resized on the fly by Cloudflare to exactly two widths (1200 grid, 2560 lightbox), plain `<img>`, no `next/image` — keeps us inside the 5,000 free resizes a month.
- 2026-12-04 — All video is YouTube embeds behind a click-to-load facade (`youtube-nocookie.com`) — no video hosting costs, and no YouTube OAuth or API quotas.
- 2026-12-06 — Lenis (`lenis` package) for smooth, inertial scrolling, turned off under `prefers-reduced-motion` — matches the timtadder.com reference feel, is small, and keeps native scroll and sticky positioning working.
- 2026-12-06 — Kept the C3 `opennext` variant, not its new default `vinext` — the spec targets the OpenNext adapter and its R2 page cache.
- 2026-12-06 — Until R2 exists, `imageUrl()` falls back to pre-generated 1200/2560 files in `public/sample/` (built by `scripts/prepare-samples.sh` with macOS `sips`) — the cdn-cgi resizer doesn't run locally, the originals exceed the 25 MiB static-asset limit, and this keeps the two-widths rule in dev without adding a package.
- 2026-12-06 — `public/sample/` is gitignored; the script is committed — keeps about 80 MB of throwaway images out of git.
- 2026-12-06 — vitest (dev only) for unit tests — the standard runner for TS and Vite, and it doesn't ship in the Worker.
- 2026-12-06 — The project page caps every image at 90vh, behind one flag (`CAP_IMAGE_HEIGHT`). The capped width comes from the stored aspect ratio (`--ar`), so space is reserved before the image loads — portraits at full column width are about 1.5 screens tall.
- 2026-12-06 — Project pages are fully static (`generateStaticParams` + `dynamicParams = false`) — no per-request CPU on public routes.
- 2026-12-06 — The home page is a stack of full-screen sticky slides, one per published project cover, each titled "- TITLE -" and linking to its project — the client's reference design; it stays static and costs no JS beyond Lenis.
- 2026-12-06 — Nav is Home, Portfolios, Projects | Mridul Pahwa | About, Contact, Search; the Portfolios nav item lists categories (static `/portfolios/[category]` pages) and Projects lists all work (`/work`) — the client asked for both items; using categories for Portfolios reuses the spec's `category` field, and static pages beat `?category=` for CPU.
- 2026-12-06 — The contact form sends email through the Workers `send_email` binding's builder API (Cloudflare Email Routing), with no npm package and no D1 table — the client wants enquiries by email; it's free and keeps the bundle small.
- 2026-12-06 — Contact spam protection is a honeypot field plus validation on both client and server; Turnstile is held in reserve — enough for a low-traffic portfolio, with no third-party script.
- 2026-12-06 — Search is client-side over a small static index of published projects — the 10 ms CPU limit, and the number of projects is tiny.
- 2026-12-06 — Book-a-call links out to Calendly from /contact (and /book redirects there) instead of an inline embed for now — the booking URL is still a placeholder; the inline embed can come back once it's real.
- 2026-12-06 — Site typeface is Raleway, self-hosted at build via `next/font` — it matches the reference's thin, wide uppercase; `next/font` is built into Next, so no package was added.
- 2026-12-06 — The footer is a booking headline ("Let's create together. ↗", linking to Calendly), a link row, and the name as a full-width cropped signature; it replaces the photo banner and link columns — the client chose this over the reference variants; it is one strong call to action, and the SVG `textLength` fit needs no JS.
- 2026-12-06 — The favicon is an "MP" monogram drawn as SVG paths, not text — renders the same everywhere without depending on fonts.
- 2026-12-06 — Consecutive portraits (width/height ≤ 0.85) pair side by side automatically, sized to the same height with no crop. Stored order is kept, a lone portrait stays single, and pairs stack below 600px. This reverses the earlier "no row-grouping" call — a capped single portrait left half the column empty. Pairing is behind `PAIR_PORTRAITS`, and an admin per-photo override comes later via a D1 column (to be approved then).
- 2026-12-06 — A portrait with no portrait neighbour now pulls the next portrait up beside it (up to 6 items ahead), and the portrait cut-off rose from 0.85 to 0.9 — consecutive-only pairing still left lone portraits with half the row empty (3 in The Gathering). The client accepts this small reorder for those photos; only the unpaired odd one stays single.
- 2026-12-06 — Gap between project-page photos widened from 5px to 12px (`--media-gap`) — the client wanted slightly thicker separations; one variable covers rows and pairs.
- 2026-12-06 — The footer name is no longer cropped: it now sits fully inside the footer padding, and the headline keeps the arrow attached to its last word, capped at 122px — the client said the cropped name read as overflowing the footer.
