# Photography Portfolio — Build Spec

Dec 4, 2026 · @Shubh

## Overview

We're building a portfolio site for a photography and videography client, plus an admin dashboard where the client creates projects and adds photos and YouTube videos themselves. It runs entirely on Cloudflare's free plans: $0/month plus the domain, and a few cents once photo storage passes 10 GB.

- **Lowest running cost:** every service is on a free tier, and each one has a $0–5 path if a limit is ever hit.
- **Client self-serve:** projects, photos, videos, bio, social links and the booking link are all edited in the dashboard, with no developer involved.
- **Full-resolution photos:** originals are stored untouched; visitors get fast resized copies.
- **Bookings:** a Calendly embed, and links to the client's socials on every page.

## Scope

Version 1 is a public portfolio and a single-admin dashboard. Anything that turns it into a client-delivery or e-commerce product is out.

**In v1**

- Public site: home, a work grid with a category filter, project pages (photos and YouTube videos, with a lightbox), about, booking (Calendly), and social links.
- Admin: sign-in; create, edit, publish, reorder and delete projects; upload, reorder and delete photos, set the cover and alt text; add YouTube links; edit site settings.

**Out of v1** (each is weeks of work or a different product)

- Private client galleries, proofing or file delivery. If the client needs these, link out to a gallery service such as Pixieset.
- Print sales or any payments.
- Watermarking or download protection.
- Admin roles. Extra people can be allowed to sign in, but everyone who signs in can do everything.
- Self-hosted video. All video is YouTube embeds.
- Unlimited design revisions. The contract sets the number of rounds.

## Architecture and stack

Everything except the video and booking embeds runs in one Cloudflare account on free plans.

&#91;embedded content: architecture · Cloudflare services and the two embeds\]

Visitors get pages from the Worker and photos from Cloudflare's resizer. The client signs in through Access and uploads photos straight to R2.

| Piece | Service | Monthly cost |
| --- | --- | --- |
| Hosting | Next.js on Cloudflare Workers, via the OpenNext adapter | $0 |
| Database | D1 | $0 |
| Photo storage | R2 | $0 up to 10 GB, then $0.015/GB |
| Photo resizing | Cloudflare image transformations | $0 up to 5,000 unique resizes |
| Admin login | Cloudflare Access | $0 under 50 users |
| Video | YouTube embeds | $0 |
| Booking | Calendly embed | The client's Calendly plan |
| Domain | Any registrar | The registrar's yearly price |

## Data model

Three D1 (SQLite) tables cover everything: projects, their media (photos and YouTube videos in one ordered list), and key-value site settings.

```sql
CREATE TABLE projects (
  id             TEXT PRIMARY KEY,          -- uuid
  slug           TEXT NOT NULL UNIQUE,      -- /work/<slug>
  title          TEXT NOT NULL,
  description    TEXT,
  category       TEXT,                      -- e.g. wedding, portrait, commercial
  cover_media_id TEXT,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  sort_order     INTEGER NOT NULL DEFAULT 0,
  shoot_date     TEXT,                      -- ISO date
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE media (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('image', 'youtube')),
  r2_key      TEXT,      -- image: photos/<project_id>/<id>.<ext>
  youtube_id  TEXT,      -- youtube: the 11-character video id
  width       INTEGER,   -- image: original pixel size
  height      INTEGER,
  blur_data   TEXT,      -- image: tiny base64 placeholder
  alt         TEXT,
  title       TEXT,      -- youtube: title from oEmbed
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX media_project_order    ON media(project_id, sort_order);
CREATE INDEX projects_status_order  ON projects(status, sort_order);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,  -- bio, contact_email, calendly_url, socials, hero
  value TEXT NOT NULL      -- JSON
);
```

- **Width and height are stored at upload** so the grid reserves each photo's space before it loads, with no layout jump.
- **Deleting a photo or project must also delete its R2 files** in the same server action. The database cascade doesn't touch R2.
- **The indexes matter for cost:** D1 counts every row a query scans against the daily free limit, not just the rows it returns.
- **First build decision:** Drizzle ORM, or plain SQL with `wrangler d1 migrations`.

## Public site

Six views, all cached and refreshed when the client publishes a change.

| Page | Route | What's on it |
| --- | --- | --- |
| Home | `/` | Hero image, featured published projects |
| Work | `/work` | Grid of published projects, category filter (`?category=`) |
| Project | `/work/[slug]` | Title, description, photo grid with lightbox, YouTube videos inline |
| About | `/about` | Bio, portrait, contact email |
| Book | `/book` | Calendly inline embed |
| Footer | every page | Social links from settings |

- **Photos:** plain `<img>` tags with two Cloudflare URLs: 1200 px in grids, 2560 px in the lightbox. Each tag carries `width` and `height`, a blur placeholder, and `loading="lazy"` below the fold.
- **Lightbox:** swipe on mobile, arrow keys on desktop, Esc to close.
- **Videos:** a click-to-load facade shows the YouTube thumbnail and loads the player only on click, using `youtube-nocookie.com`.
- **SEO:** a title, description and social preview image per project (the cover at 1200 px, so no extra resize), plus `sitemap.xml` and `robots.txt`.

## Admin dashboard

The dashboard lives at `/admin` behind Cloudflare Access. The client signs in with a one-time code sent to their email, so we build no login screens.

**Projects list**

- Create a project: title (slug filled in from it), description, category, shoot date.
- Switch between draft and published, drag to reorder, delete with a confirmation.

**Project editor**

- Drag-and-drop multi-photo upload with a progress bar per file.
- Drag to reorder photos and videos, set the cover, edit alt text, delete.
- Add a video by pasting a YouTube link. The dashboard checks it and pulls the title and thumbnail.

**Settings**

- Bio, contact email, Calendly URL, social links, hero image.

**Publishing**

- Saving a published project refreshes the cached home, work and project pages, so changes show up within seconds.

**Upload guardrails** (checked in the browser before upload, with a clear message)

- JPEG, PNG or WebP only.
- Up to 100 MB, 100 megapixels and 12,000 px on a side: the most Cloudflare's resizer accepts.

## Media handling

Photos go from the client's browser straight to R2 at full resolution, and Cloudflare resizes them on the fly to exactly two widths. Videos are YouTube links.

**Photo upload flow**

1. The client drops files. The browser reads each file's width and height, rejects anything over the guardrails, and makes a tiny blur placeholder.
2. The browser asks `POST /api/admin/uploads` for a signed upload URL. The Worker signs it with `aws4fetch`, using R2 API keys stored as Worker secrets. Key format: `photos/<projectId>/<mediaId>.<ext>`.
3. The browser uploads the original straight to R2 with a progress bar. The file never passes through the Worker.
4. The browser calls `POST /api/admin/media` to save the row: key, width, height, blur placeholder.

**Photo display**

- Grid: `https://media.<domain>/cdn-cgi/image/width=1200,quality=85,format=auto/<key>`
- Lightbox: the same URL with `width=2560`.
- Only these two widths are ever requested. Don't use `next/image`: its `srcset` asks for many widths, and each one counts against the free resize limit.
- The R2 bucket needs a CORS rule allowing uploads from the site's domain.

**Videos**

- The client uploads to YouTube (public or unlisted) and pastes the link. We store the video ID.
- The title comes from YouTube's oEmbed endpoint, which needs no API key. The thumbnail comes from `i.ytimg.com`.
- No uploading to YouTube from the dashboard: it would need OAuth, API quotas and Google app verification.

**Trade-offs we accepted**

- **Originals are publicly reachable.** Every image URL contains the original's path, so anyone can remove the `/cdn-cgi/image/...` part and download the full-res file. To prevent that, generate the two sizes at upload instead and keep originals in a private bucket (about one extra day of work).
- **No moving hero.** YouTube can't do a clean background loop. If the client wants one, use a short compressed MP4 of a few MB stored in R2.

## Auth and security

Cloudflare Access guards the admin, and the Worker checks Access's token itself, because Cloudflare's docs say a Worker behind Access must still validate it ([docs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)).

- **Access application** on `<domain>/admin*` and `<domain>/api/admin*`. The policy allows the client's email and Shubh's. Login is a one-time code sent by email.
- **Token check on every admin route and server action:** verify the `Cf-Access-Jwt-Assertion` header with `jose`, against the team's signing keys and the application's AUD tag (stored as a Worker secret). One shared helper; any request without a valid token gets a 401.
- **Close the side doors** in `wrangler.jsonc`: `"workers_dev": false` and `"preview_urls": false`. Turning off `workers.dev` alone leaves preview URLs live ([docs](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)), and either one would bypass Access on the custom domain.
- **R2 API token** scoped to the photo bucket only, with object read and write permissions, stored as Worker secrets.
- **Accounts in the client's name:** Cloudflare, domain and YouTube, with Shubh added as a member. The client owns everything if the engagement ends.

## Free-tier limits

A portfolio stays far inside every free allowance. Most free limits stop working when hit instead of charging, so they go on a monthly check.

| Service | Free allowance | When it's hit | Our plan |
| --- | --- | --- | --- |
| Workers requests | 100,000/day; static files are free and uncounted | Requests fail | Far below |
| Workers CPU | 10 ms per request; waiting on the database doesn't count | Error 1102 | Cache public pages; keep admin routes light |
| Worker size | 3 MB compressed | Deploy fails | `aws4fetch`, not the AWS SDK; watch `wrangler` output |
| D1 reads and writes | 5M rows read, 100k written per day | Queries fail until 00:00 UTC | Indexes; real use is tiny |
| D1 storage | 500 MB per database, 5 GB per account | Writes fail | A few MB |
| D1 queries | 50 per request | Request fails | One or two batched queries per page |
| R2 storage | 10 GB-month, 1M writes, 10M reads per month; downloads free | Billed $0.015/GB-month | About 24 GB in year 1, about $0.21/month |
| Image resizing | 5,000 unique resizes/month | New sizes fail; cached ones keep loading | 2 per photo, so about 2,500 photos |
| Access | Free under 50 users | — | 2 users |
| Workers Builds | 3,000 build minutes/month, 1 at a time | Builds stop | Far below |

- **If a limit is ever hit:** the $5/month Workers Paid plan lifts the Workers and D1 caps; extra resizes cost $0.50 per 1,000.
- **Monthly check** (part of maintenance): the Workers error rate, D1 rows read and written, R2 storage, and the resize count in the Cloudflare dashboard.
- **R2 estimate** assumes about 25 MB per photo, 300 photos at launch and 60 added a month.

## Setup and deployment

Ten steps, in this order. The client's account comes first so nothing has to be moved later.

1. **Cloudflare account** in the client's name, with their card on file (R2 usage past the free tier bills there). The client invites Shubh as an admin.
2. **Domain:** add the site to Cloudflare and switch the domain's nameservers to Cloudflare.
3. **Scaffold:** `npm create cloudflare@latest -- client-site --framework=next --platform=workers`
4. **D1:** `wrangler d1 create client-site-db`, bind it as `DB`, and apply the schema as migrations.
5. **R2:**
   1. Create the bucket `client-photos` and connect the custom domain `media.<domain>`.
   2. Turn on image transformations for the zone.
   3. Add a CORS rule allowing `PUT` from `https://<domain>`.
   4. Create an R2 API token scoped to this bucket and store it with `wrangler secret put`.
6. **`wrangler.jsonc`:** bindings `DB` and `PHOTOS`, the custom domain route, `"workers_dev": false` and `"preview_urls": false`.
7. **Caching:** point OpenNext's page cache (`open-next.config.ts`) at a separate R2 bucket, and refresh affected pages on publish.
8. **Access:** in Zero Trust, create an application for `/admin*` and `/api/admin*` with the two allowed emails. Save the AUD tag as a secret and add the `jose` token-check helper.
9. **Deploys:** connect the GitHub repo in Workers Builds, so pushes to `main` deploy to production.
10. **Smoke test:**
    1. Upload a 60 MP photo and check that both sizes render.
    2. Publish a project and check that its page updates.
    3. Check that `/admin` asks for a login and that the `workers.dev` URL doesn't respond.

## Build plan

About 13–18 working days, or 3–4 weeks solo. The admin and upload flow come first, so the client can load real work while the public site is built.

| Phase | What's done at the end | Days |
| --- | --- | --- |
| 0. Setup | Accounts, DNS, D1, R2, Access, deploys working (setup steps 1–9) | 1–1.5 |
| 1. Admin core | Schema, token check, projects create/edit/publish/reorder, settings | 2–3 |
| 2. Photo uploads | Signed uploads, progress bars, dimensions and blur, reorder, cover, alt, delete (R2 files too) | 2–3 |
| 3. YouTube | Paste a link, validate, oEmbed title and thumbnail, click-to-load player | 0.5–1 |
| **Client starts loading content** |  |  |
| 4. Public site | Home, work grid and filter, project pages and lightbox, about, booking, footer, SEO | 4–6 |
| 5. Caching | OpenNext cache on R2, page refresh on publish | 1 |
| 6. Launch | Performance, mobile, accessibility, limit checks, handoff doc and walkthrough video | 2–3 |
| **Total** |  | **13–18** |

- **Not included:** visual design. Add 3–5 days if there's no designer or reference sites.
- **Calendar time:** client feedback rounds usually take longer than the build itself, so plan the launch date with them.

## Open questions for the client

The first one changes the build; the rest are content and logistics to collect before phase 4.

- [ ] Is it OK that anyone who finds an image URL can download the full-resolution original? If not, we generate sizes at upload instead (about 1 extra day).
- [ ] Does the client own a domain, and can its DNS move to Cloudflare?
- [ ] Hero: a still image, or a short looping video?
- [ ] YouTube: an existing channel? Public or unlisted videos? OK with YouTube's player branding?
- [ ] Categories for the work filter.
- [ ] Launch content: number of projects, bio, portrait, social links, Calendly URL.
- [ ] Design: reference sites or a designer? How many revision rounds?
- [ ] Ownership and upkeep: confirm all accounts are in the client's name, and agree maintenance retainer terms.

## Sources

Prices and limits are as of the doc date. Check them again before quoting the client.

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits) and [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits) and [D1 free-tier enforcement](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing)
- [Images pricing](https://developers.cloudflare.com/images/pricing) and [Images limits](https://developers.cloudflare.com/images/get-started/limits/)
- [Cloudflare Access plans](https://www.cloudflare.com/en-au/products/cloudflare-access) and [Validate Access JWTs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
- [workers.dev and preview URLs](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
- [OpenNext adapter for Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
- [Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)
