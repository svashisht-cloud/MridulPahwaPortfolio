# Architecture

## Overview
Public portfolio for Mridul Pahwa (photo and video) on Cloudflare's free plans: home slides, portfolios, projects, project pages, about (placeholder), contact (call, WhatsApp, email form), search, header and footer. Content comes from typed sample data for now; D1, R2, Access and the admin are planned.

## Stack and services
| Piece | Choice | Status |
| --- | --- | --- |
| Framework | Next.js 16.4 (App Router, TS, Tailwind 4) | built |
| Hosting | Cloudflare Workers via `@opennextjs/cloudflare` | built (not deployed) |
| Smooth scroll | `lenis` | built |
| Tests | vitest | built |
| Database | D1 | planned |
| Photo storage | R2 + custom domain `media.<domain>` | planned |
| Resizing | Cloudflare image transformations (`/cdn-cgi/image/`) | planned (local stand-in built) |
| Page cache | OpenNext incremental cache on R2 | planned |
| Admin auth | Cloudflare Access + `jose` JWT check | planned |
| Video | YouTube embeds, click-to-load | built (facade) |
| Booking | Calendly link (button on /contact) | built (placeholder URL) |
| Contact email | Workers `send_email` binding (Email Routing) | built (placeholder addresses) |
| Font | Raleway via `next/font/google` (self-hosted at build) | built |

## Directory map
- `CLAUDE.md`: rules and commands. Imports this file and `AGENTS.md`.
- `AGENTS.md`: written by `next dev`. Points at the version-matched docs in `node_modules/next/dist/docs/`.
- `docs/spec.md`: the full build spec. `docs/decisions.md` is the decision log.
- `wrangler.jsonc`: Worker config: assets, `IMAGES`, `WORKER_SELF_REFERENCE`, `SEND_EMAIL` bindings, and the `CONTACT_TO_EMAIL`/`CONTACT_FROM_EMAIL` vars. Run `npm run cf-typegen` after editing it.
- `open-next.config.ts`: OpenNext config (R2 cache not enabled yet).
- `next.config.ts`: redirects `/book` to `/contact#book`.
- `scripts/prepare-samples.sh`: originals become `public/sample/{1200,2560}/` plus `src/lib/sample-manifest.json`.
- `src/app/layout.tsx`: root layout: `SmoothScroll`, then skip link, `SiteHeader` (gets the search index), `<main>`, `SiteFooter`, `BackToTop`.
- `src/app/globals.css`: all site CSS: variables, header and mobile menu, home slides, grids, project column, contact, search, footer.
- `src/app/page.tsx`: home: one sticky full-screen slide per published project.
- `src/app/portfolios/page.tsx`: category cards. `portfolios/[category]/page.tsx` is a static project grid per category.
- `src/app/work/page.tsx`: "Projects": a grid of every published project.
- `src/app/work/[slug]/page.tsx`: the project page (static).
- `src/app/contact/page.tsx`: book a call, WhatsApp, and the enquiry form.
- `src/app/about/page.tsx`: placeholder bio.
- `src/app/api/contact/route.ts`: POST: validate, then `env.SEND_EMAIL.send()`. This is the only dynamic route.
- `src/components/SmoothScroll.tsx`: Lenis provider plus `useSmoothScroll()` (`stop`, `start`, `scrollTo`, `lenis`).
- `src/components/SiteHeader.tsx`: split nav (Home, Portfolios, Projects | name | About, Contact, Search). It is `overlay` (fixed, transparent, white) on `/` and `solid` (sticky, white) elsewhere, condenses after 100px, and has a burger menu at 960px and below.
- `src/components/SearchOverlay.tsx`: full-screen search over the static index.
- `src/components/SiteFooter.tsx`: booking headline (Calendly), link row, and the full-width name signature.
- `src/components/ContactForm.tsx`: client form: validation, honeypot, status messages.
- `src/components/MediaImage.tsx`: the only `<img>` for stored photos (takes a `sizes` preset).
- `src/components/`: also `ProjectGrid` (two-up cover cards), `ScrollCue` (home "SCROLL" chevron), `BackToTop` (appears after 600px), `YouTubeFacade` (thumbnail, then nocookie iframe on click) and `useScrolledPast` (scroll-threshold hook).
- `src/lib/images.ts`: `imageUrl()`, `buildSrcSet()`, `IMAGE_WIDTHS`, `IMAGE_SIZES`.
- `src/lib/types.ts`: `Project`, `Media` (`ImageMedia | YouTubeMedia`), `ProjectWithMedia`.
- `src/lib/projects.ts`: data access: `getPublishedProjects`, `getProjectBySlug`, `getRelatedProjects`, `getCover`, `getCategories`/`getCategory`, `getSearchIndex`.
- `src/lib/search.ts`: `searchProjects()`: every term must match, title matches rank first, ignores accents.
- `src/lib/contact.ts`: `parseContact()` (shared by the client and the Worker), the email text, and header-safe `oneLine()`.
- `src/lib/site-config.ts`: `SITE_NAME`, nav, contact (WhatsApp, Calendly, email) and socials. Contact values are **placeholders**.
- `src/lib/sample-data.ts`: 7 sample projects (6 published, 1 draft) from `sample-manifest.json`.
- `src/lib/scroll-config.ts`: Lenis tuning and scroll thresholds.
- `src/lib/layout-config.ts`: `CAP_IMAGE_HEIGHT`, `PAIR_PORTRAITS`, `PORTRAIT_MAX_RATIO`, `PAIR_MAX_LOOKAHEAD`.
- `src/lib/rows.ts`: `groupMediaRows()`: pairs portraits into rows (pulls the next portrait up when needed).
- `src/lib/*.test.ts`: unit tests.

## Data model
D1 schema (**planned**, from `docs/spec.md`):
```sql
projects(id TEXT PK, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT, category TEXT,
         cover_media_id TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
         sort_order INTEGER NOT NULL DEFAULT 0, shoot_date TEXT, created_at TEXT, updated_at TEXT)
media(id TEXT PK, project_id TEXT NOT NULL → projects(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('image','youtube')), r2_key TEXT, youtube_id TEXT,
      width INTEGER, height INTEGER, blur_data TEXT, alt TEXT, title TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT)
settings(key TEXT PK, value TEXT NOT NULL)   -- JSON values: bio, contact_email, calendly_url, socials, hero
INDEX media_project_order(project_id, sort_order); INDEX projects_status_order(status, sort_order)
```

TypeScript types in use now (`src/lib/types.ts`, camelCase of the columns): `Project`, `ImageMedia` (`kind: 'image'`), `YouTubeMedia` (`kind: 'youtube'`), and `ProjectWithMedia` = `Project` + `media[]` in sort order.

**Proposed, needs approval:** `Project.links?: {label, href}[]`, for the client and credit links under a project. It isn't in the schema yet; it would be a JSON `links` column on `projects`.

## Rendering and caching
- Every page is prerendered at build time: `/`, `/work`, `/work/[slug]`, `/portfolios`, `/portfolios/[category]`, `/contact` and `/about`. Dynamic segments use `generateStaticParams` with `dynamicParams = false`, so unknown or draft slugs return 404. No page needs per-request CPU.
- The only Worker-executed route is `POST /api/contact`: one JSON parse and one binding call.
- Search runs in the browser. The index (slug, title, category, description) is serialised into the layout, which is fine for tens of projects. Revisit if it grows into the hundreds.
- Static assets are served by Workers Assets, which is free and doesn't count as Worker requests. `public/_headers` makes `/_next/static/*` immutable.
- Planned: once D1 exists, pages come from the OpenNext R2 incremental cache and are revalidated on publish.

## Media
- **URL helper (`src/lib/images.ts`):** the only place image URLs are built. There are exactly two widths, `1200 | 2560`; a third fails typecheck and throws at runtime.
  - `sizes` presets: `IMAGE_SIZES` (project column), `FULL_BLEED_SIZES` (`100vw`: home slides, footer banner) and `GRID_SIZES` (two-up cards) and `PAIR_SIZES` (half a portrait pair). Every preset still uses the same 2 widths.
  - With `NEXT_PUBLIC_MEDIA_BASE` set: `${base}/cdn-cgi/image/width=W,quality=85,format=auto/${r2Key}`.
  - Without it (current local mode): `/sample/W/<basename of r2Key>`, served from the pre-generated files. These are never upscaled; small originals stay at their own size.
- **`<img>` rules:** plain `<img>` with `width`/`height` = the original's pixel size, `srcset` = 1200w + 2560w plus a `sizes` preset. The first image on a page is `eager` with `fetchpriority=high`; the rest are `lazy`. No `next/image`.
- **Project page layout:**
  - One centered column, `--column-max: 1110px`, with `--column-pad: 15px` side padding below 1140px.
  - Items stack in stored order, with `--media-gap: 12px` between them (and between the two photos of a pair).
  - **Portrait pairs** (`PAIR_PORTRAITS`): images with width/height ≤ `PORTRAIT_MAX_RATIO` (0.9) share a row two at a time.
    - A portrait pairs with the next unused portrait. If that one isn't adjacent, it's pulled up beside it from up to `PAIR_MAX_LOOKAHEAD` (6) items ahead; this is the only reordering. With no partner in reach, it stays single. Videos and landscapes never pair.
    - Cells use `flex-grow` = aspect ratio, so both photos get the same height with no crop.
    - With the height cap on, the row is limited to `90vh × (r1 + r2) + gap` wide.
    - Below 600px pairs stack. Each half uses `PAIR_SIZES`. Planned: an admin per-photo override (needs a D1 column).
  - No text above the media: the page opens on the first image directly under the header.
  - After the last item comes the title (bold), then the description and links, centered, small and muted grey. Then three related projects (the next three published in sort order, wrapping) in three columns with uppercase titles.
  - Height cap: when `CAP_IMAGE_HEIGHT` is on, each image is `width: min(100%, 90vh × ratio)` and centered, using the stored ratio `--ar` so space is reserved before load. When it's off, every image is full column width.
  - YouTube items are a 16:9 box at full column width.
- **Covers:** `getCover()` uses `coverMediaId`. Sample data picks each project's first landscape photo, since full-screen slides crop portraits badly.
- **Home:** each published project is a `100svh` sticky `<section>`, so the next slide scrolls up over the previous one. The cover is `object-fit: cover`, with a centered "- TITLE -" link at 60% height. Only the first slide's image is eager.
- **Footer:** a dark panel with a dot grid and warm glow (`--footer-accent: #e8b874`). "BOOK A 20-MIN CALL" and a giant "Let's create together. ↗" link to Calendly, then a row with © and Email/WhatsApp/social links. Last, "MRIDUL PAHWA" as an SVG `<text>` with `textLength=1000`, so it spans the footer width at any size, with full letters inside the footer padding and a soft fade.
- **Favicon:** `public/favicon.svg`, an "MP" monogram drawn as paths, in white on a black rounded square.
- **Header:** see `SiteHeader` above. The name sits in the middle, with Raleway uppercase and wide tracking.

## Contact
- `/contact` has three ways to get in touch: "Book a call" (opens Calendly in a new tab), "Chat on WhatsApp" (a `wa.me/<number>?text=…` link) and the enquiry form (name, email, optional phone and shoot type, message).
- The form is validated on the client and again in the Worker with the same `parseContact()`.
- **Spam:** the form has a hidden `website` honeypot. When it's filled, the Worker returns a fake success and sends nothing. Turnstile is a later option if spam appears.
- **Sending:** `env.SEND_EMAIL.send({from, to, replyTo: visitor, subject, text})`, plain text only. Name and subject go through `oneLine()` so a visitor can't inject email headers. When the binding or vars are missing, the Worker returns 503 with a "use WhatsApp" message.
- **Locally:** wrangler and miniflare save sent emails under `.wrangler/tmp/email/`; nothing is delivered.
- **Before deploy:** turn on Email Routing for the domain, verify Mridul's address as a destination, set `CONTACT_TO_EMAIL` to it and `CONTACT_FROM_EMAIL` to an address on the domain, and optionally restrict the binding with `destination_address`.

## Scrolling
- Lenis runs on the window (`SmoothScroll`, client component in the root layout). Tuning is in `src/lib/scroll-config.ts`: `lerp 0.07`, `wheelMultiplier 0.9`, native touch, `anchors: true`, `autoRaf`.
- Lenis's CSS (`lenis/dist/lenis.css`) is imported. Keyboard scrolling stays native. Sticky positioning and native `scroll` events keep working.
- `prefers-reduced-motion: reduce` means Lenis isn't created (native scroll), and it reacts if the setting changes.
- `useSmoothScroll()` exposes `stop()` and `start()` for the lightbox. Under native scroll these lock and unlock `html` overflow. It also exposes `scrollTo()`.

## Auth (planned)
- Cloudflare Access protects `/admin*` and `/api/admin*`, with an email one-time-code login for two allowed emails.
- Every admin route and server action verifies `Cf-Access-Jwt-Assertion` with `jose`, against the team's signing keys and the AUD tag (a Worker secret), through one shared helper. Requests without a valid token get a 401.
- R2 uploads use URLs presigned with `aws4fetch`, using a bucket-scoped API token stored as Worker secrets.

## Free-tier limits
| Limit | Free | Our guard |
| --- | --- | --- |
| Worker size | 3 MB gzip | currently **≈1.0 MB** gzip (1,039 KiB, 2026-12-06); no heavy dependencies |
| CPU per request | 10 ms | static or cached public pages |
| Requests | 100k a day | static assets don't count |
| Image resizes | 5,000 unique a month | 2 widths only, so about 2,500 photos |
| D1 | 5M rows read and 100k written a day; 50 queries per request | indexes; 1–2 batched queries per page |
| R2 | 10 GB-month | about $0.015/GB beyond that |
| Static asset file | 25 MiB each | originals never go in `public/` |

## Status and next steps
**Built:** everything in the Overview, plus Lenis, the image helper, portrait pairing and 30 unit tests. Dev and preview both work.

**Next:**
1. D1 schema and migrations (decide between Drizzle and plain SQL), with `projects.ts` reading D1.
2. Access and the JWT helper, then the admin.
3. R2 uploads.
4. Real about content, the lightbox (using `useSmoothScroll().stop/start`), and SEO extras (`sitemap.xml`, `robots.txt`).
5. Replace the placeholders in `src/lib/site-config.ts` (WhatsApp, Calendly, email, socials) and the `wrangler.jsonc` contact vars. Later these move to the D1 `settings` table.
6. Set `metadataBase` once the domain is known; the build currently warns about it.
7. Rename the Worker if the client wants a different name. It is currently `mridul-portfolio` in `wrangler.jsonc` and `package.json`.

**TODO before the first production deploy:** set `"workers_dev": false` and `"preview_urls": false` in `wrangler.jsonc`. Either one left on would bypass Access on the custom domain.
