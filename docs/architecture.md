# Architecture

## Overview
Public portfolio for Mridul Pahwa (photo and video) on Cloudflare's free plans: a home page that sells (hero, intro, featured projects, film strip, partner pitch, "it's me", call to action), services (a hover list), portfolios, projects (filters, grid or list, tilt cards), project pages (with a lightbox), about (photo, story, facts, steps, a polaroid pile), contact (call, WhatsApp, email form), customer reviews (a review form at `/review` and per-customer links `/review/<code>`, approved in the admin, shown on home, on their project's page and at `/reviews`), a "Trusted by" strip, search, header and footer. Content and contact settings come from D1 (seeded with sample data, locally and remotely); pages are prerendered and served from an R2 page cache, and only a publish re-renders a page. An admin at `/admin` (behind Cloudflare Access) creates and edits projects, uploads photos to R2 and publishes, and edits the site settings (contact, socials, services, about, Trusted by), and manages reviews and review links. Photos are stored pre-sized (1200 and 2560, made in the browser at upload) and served by the Worker at `/media/*` until the domain exists.

## Stack and services
| Piece | Choice | Status |
| --- | --- | --- |
| Framework | Next.js 16.4 (App Router, TS, Tailwind 4) | built |
| Hosting | Cloudflare Workers via `@opennextjs/cloudflare` | deployed to `https://mridul-portfolio.nucaluregaming.workers.dev` (temporary address) |
| Smooth scroll | `lenis` | built |
| Tests | vitest (168 tests) | built |
| Database | D1, plain SQL + `wrangler d1 migrations` (no ORM) | built; remote DB in APAC, migrated and seeded |
| Photo storage | R2: `mridul-portfolio-media` (web copies) + `mridul-portfolio-originals` (private); served at `/media/*` by the Worker, `media.<domain>` after launch | built; remote buckets created, samples uploaded |
| Resizing | In the admin's browser at upload (canvas, WebP 0.85, JPEG fallback); no Cloudflare resizing | built |
| Page cache | OpenNext R2 incremental cache + D1 tag cache, on-demand revalidation | built; remote bucket and tag DB created |
| Admin auth | Cloudflare Access (team `broad-sound-96ad`) + `jose` JWT check | live: whole workers.dev address behind Access |
| Video | YouTube embeds, click-to-load | built (facade) |
| Booking | Calendly link (button on /contact) | built (placeholder URL) |
| Contact email | Workers `send_email` binding (Email Routing) | built (placeholder addresses) |
| Fonts | Raleway (body and UI), Archivo at 125% width and weight 800 (the header name), JetBrains Mono (the tagline, the marquee, kickers, buttons and the menu's category links), and Permanent Marker (the brushed accent word in home headlines, `--font-brush`); all via `next/font/google` (self-hosted at build) | built |

## Directory map
- `CLAUDE.md`: rules and commands. Imports this file and `AGENTS.md`.
- `AGENTS.md`: written by `next dev`. Points at the version-matched docs in `node_modules/next/dist/docs/`.
- `docs/spec.md`: the full build spec. `docs/decisions.md` is the decision log.
- `wrangler.jsonc`: Worker config. `main` is `worker.ts`. Bindings: assets, `IMAGES` (unused; was for next/image), `WORKER_SELF_REFERENCE`, `SEND_EMAIL`, `DB` (`mridul-portfolio`) and `NEXT_TAG_CACHE_D1` (`mridul-portfolio-tags`), both D1 in APAC; R2 `NEXT_INC_CACHE_R2_BUCKET` (`mridul-portfolio-cache`), `MEDIA_BUCKET` (`mridul-portfolio-media`) and `ORIGINALS_BUCKET` (`mridul-portfolio-originals`); vars `CONTACT_TO_EMAIL`/`CONTACT_FROM_EMAIL` and `ACCESS_TEAM_DOMAIN`/`ACCESS_AUD` (the Access app on the workers.dev address; not secrets). `env.build` repeats the D1 bindings with `DB` set to `"remote": true`; it is only for the deploy build (never `wrangler deploy --env build`). Keep its database ids in step with the top level. Run `npm run cf-typegen` after editing it.
- `.dev.vars` (gitignored): `D1_QUERY_LOG=1`, `ADMIN_DEV_EMAIL` (skips the admin login, honoured only on localhost), and an empty `ADMIN_EMAILS` (so it is typed; production sets it as a secret).
- `worker.ts`: Worker entry; a small router in front of `.open-next/worker.js`. It serves `GET /media/*` from `MEDIA_BUCKET`, checks the Access JWT for `/admin*` and `/api/admin*` (on the URL-decoded path), and streams `PUT /api/admin/upload` into R2, all without booting Next. With `D1_QUERY_LOG=1` it logs `[d1] GET /path app=N (s stmts) tags=N (s stmts)` per request (round trips to `DB` and to the tag cache).
- `open-next.config.ts`: R2 incremental cache, D1 tag cache, `enableCacheInterception`. No queue.
- `migrations/`: D1 schema (`0001_init.sql`; `0002_reviews.sql` adds `reviews` and `review_links`), applied with `npm run db:migrate:local`.
- `scripts/seed.mts`: writes `db/seed.sql` (gitignored) from the sample data; `npm run db:seed:local` runs it and applies it. Idempotent: it replaces all rows.
- `next.config.ts`: redirects `/book` to `/contact#book`.
- `scripts/prepare-samples.sh`: originals become `sample-media/{1200,2560}/` (gitignored, not deployed) plus `src/lib/sample-manifest.json`.
- `scripts/upload-samples.mts`: `npm run media:samples:local` (`-- --remote` for the real bucket) copies `sample-media/` into `MEDIA_BUCKET` at `<width>/<r2_key>` with `wrangler r2 bulk put`: every sample project photo plus `MRIDUL_PHOTO` (`sample-media/<w>/mridul.jpg`, made from the client's 1147×772 JPEG with `sips`; both copies are 1147 wide since nothing is upscaled).
- `src/app/layout.tsx`: root layout: `<html>` (with `suppressHydrationWarning`), `<body>`, font, `globals.css`, and the inline `THEME_SCRIPT` in `<head>`.
- `src/app/(site)/`: every public page (a route group, so URLs have no `(site)`). `(site)/layout.tsx` wraps them in `SiteChrome`. `src/app/not-found.tsx`: the 404, also inside `SiteChrome`.
- `src/app/globals.css`: all site CSS: colour tokens (light, `[data-theme="dark"]`, and a `prefers-color-scheme` fallback when the theme script hasn't run), header, site menu, theme toggle, admin pill, home hero, marquee, home slides, grids, project column, contact, search, footer.
- `src/app/(site)/page.tsx`: home (`getHome()`), a card stack of `StackSection`s numbered in page order: `HomeHero`; `HomeIntro` (layer id `what-i-do`, the hero's scroll cue target); the `Marquee` of the services at the top of the `FeaturedProjects` layer (under the intro when nothing is featured); `FeaturedProjects` (skipped when nothing is featured); `PartnerSection`; `AboutTeaser`; `HomeCta`. See **Home** under Media.
- `src/app/(site)/services/page.tsx`: a heading with `ServicesFan` (up to 5 service photos as tilted prints), the visible services from the `services` setting as `ServicesList`, "How booking works" (`SERVICES_STEPS`, the About page's step styles, one row of 4 from 1000px), "Good to know" (`SERVICES_FAQ` as `<details>`), then the "Have a date in mind?" call to action. A service's photo is its chosen `mediaId` (required when saving), else its category's cover, else a category cover not already shown, so the panel is never empty; a category with published work adds "See the work" (`getServicePhotos()`, one round trip).
- `src/app/(site)/portfolios/page.tsx`: category cards. `portfolios/[category]/page.tsx` is a project grid per category.
- `src/app/(site)/work/page.tsx`: "Projects": a grid of every published project.
- `src/app/(site)/work/[slug]/page.tsx`: the project page.
- `src/app/(site)/contact/page.tsx`: book a call, WhatsApp, and the enquiry form.
- `src/app/(site)/about/page.tsx`: split hero (`MRIDUL_PHOTO`, the `about` heading with a brushed word, paragraphs, "Work with me" and Calendly), facts that count up (`CountUp`), "How I work" steps, a `PolaroidPile` of up to 6 project covers, then `HomeCta`. Words come from the `about` setting (placeholder text).
- `src/app/(site)/work/page.tsx` and `portfolios/[category]/page.tsx`: a heading plus `WorkBrowser` (chips only on /work).
- Page titles: every page's name (Portfolios, Services, Projects, a category, Contact, the review form) is an `h1.page-title` (Raleway 500, tracked caps, `clamp(26px, 3.4vw, 40px)`). About and /reviews open with hero headings instead.
- `src/app/api/contact/route.ts`: POST: validate, then `env.SEND_EMAIL.send()`.
- `src/app/api/reviews/route.ts`: POST from the review form: JSON only, ≤ 20 KB, `parseReview()`, honeypot or a send under 4 s after load gets a fake success, refuses (503) when 300 reviews are already waiting, stores a `new` row (project and link from the code), then emails Mridul through `SEND_EMAIL` if configured (a failed email doesn't fail the request). Re-renders nothing: new reviews aren't public.
- `src/app/(site)/review/page.tsx` (the general link) and `review/[code]/page.tsx` (a link's page: the project's cover and "How was <project>?", the label as a greeting; prerendered from active codes, `dynamicParams`, unknown or switched-off codes 404). Both `noindex`, both render `ReviewForm`. Their intro (`.review-page__intro`) hides once the review is sent (CSS `:has(.review-thanks)`), and the page is at least one screen tall. Data: `getReviewPage(code)` = the link and the first `REVIEW_PAGE_PROJECTS` + 1 published cards in one batch (`queryReviewPage()`; a link page leaves out its own project).
- `src/app/(site)/reviews/page.tsx`: a split hero that fills the first screen ("Kind words" kicker, "In their *words*", a lede, the average as a large number with stars from 3 rated reviews, "See the work" and "Leave a review"; beside it the top review as a pull quote over its project's photo), then the other reviews as `ReviewCard`s (3 masonry columns, or sharing the width when there are 1 or 2), then `HomeCta` in `.about-cta`, so the page always ends on a full section.
- `src/app/admin/`: `page.tsx` is a static shell (no data) rendering `AdminApp`; `layout.tsx` (no site chrome, `noindex`) imports `admin.css`.
- `src/app/api/admin/`: JSON routes, each calling `adminContext()` (auth) first: `me`, `projects` (GET list, POST create), `projects/[id]` (GET, PATCH, DELETE), `projects/reorder`, `projects/[id]/media` (POST: save an uploaded photo's row, or `{kind: "youtube", url, title?}` to add a video, checked with YouTube's oEmbed: missing → 422, private or embedding off → 422, the video's title when none is typed, saved anyway if YouTube can't be reached), `projects/[id]/media/reorder`, `media/[id]` (PATCH alt/layout/title, DELETE), `hero` (GET and PUT `{ids, textSize?}`; both return `ids`, `photos` with their project via `adminGetHeroPhotos()`, and `textSize` (the `hero_text` setting); PUT revalidates `/` only), `settings` (GET settings, chosen photos and categories; PUT a partial patch checked by `parseSettingsPatch()`, then re-renders every page), `photos` (GET, paged, `?category=<id>` for one portfolio's photos, for the photo picker), `categories` (GET: every category with counts and its cover via `adminCategoryOverview()`; POST), `categories/[id]` (PATCH name/slug/description/cover, DELETE; both `publishEverything()`, and a new slug or a delete re-points services' `categorySlug`), `categories/reorder`, `reviews` (GET every review, the links and the projects; POST a review typed in by the admin, approved), `reviews/[id]` (PATCH status/fields/project/featured, DELETE), `reviews/reorder` (the home order), `review-links` (POST: a new link), `review-links/[id]` (PATCH `{active}`, DELETE; re-render `/review/<code>`), `upload` (PUT; the `next dev` twin of the streamed upload in `worker.ts`).
- `src/app/media/[width]/[...key]/route.ts`: the `next dev` twin of `/media/*` in `worker.ts`.
- `src/app/search-index.json/route.ts`: the search index as a static, cached JSON route.
- `src/components/SmoothScroll.tsx`: Lenis provider plus `useSmoothScroll()` (`stop`, `start`, `scrollTo`, `lenis`).
- `src/components/SiteHeader.tsx`:
  - Layout: social icons (left, hidden at 600px and below), the name with `SITE_TAGLINE` under it (centre), and the theme switch plus a round menu button (right, at every width).
  - It is `overlay` (fixed, transparent, white, text shadow) on `/` and `solid` elsewhere.
  - It condenses after 100px: the tagline hides and the name shrinks; the padding drops from 22px to 20px (not tighter, so the name keeps room above it). Condensed, the row centres its items and the brand drops the tagline gap, so the socials, name, theme switch and menu button share one centre line.
  - It takes `settings` and `menuCategories` and owns the menu and search state.
- `src/components/SiteMenu.tsx`: the menu. A panel slides in from the left over a dimmed page, coloured by the `--menu-*` tokens: sand `#e7dfd2` with ink text in light mode (a step darker than the paper, with a hairline edge and a soft shadow so it reads as a panel), near-black with white text in dark mode; hover and the current page are muted gold (`--menu-hover`). While it is open the header takes `--menu-ink`, except over the home hero, where it stays white.
  - Contents: `NAV` in large bold caps, the categories under Portfolios in mono, then Search, the theme switch, "Book a call" (Calendly) and socials.
  - It is always in the DOM and `inert` while closed.
  - Behaviour: Escape, the backdrop or navigating closes it; focus moves into it and back to the button; Lenis is stopped while it is open (`data-lenis-prevent` on the panel).
- `src/components/SocialIcon.tsx`: `SocialIcon` (line icons matched by label: Instagram, YouTube, Facebook, LinkedIn, Vimeo, Behance, TikTok, X) and `SocialLinks` (falls back to the label as text).
- `src/components/HomeHero.tsx`: up to 3 photos side by side (`HERO_SIZES`), each linking to its project, under the `HERO_HEADLINE` ("Timeless visuals for / extraordinary moments.", first line in ivory `--accent-on-dark`). Its size is `data-text` from the `hero_text` setting: small `clamp(20px, 4.4vw, 82px)`, medium `clamp(24px, 6vw, 112px)`, large `clamp(28px, 7.2vw, 140px)` (the most that keeps "extraordinary moments." on one line). Panels arrive in display order from `queryHome()`. A soft ivory gradient frame (`--frame`, 8–18px) surrounds the photos.
  - The photos settle from a slight zoom on load.
  - Below 768px the photos share one panel and crossfade every 6s (CSS only, keyed on `data-count`).
- `src/components/Marquee.tsx`: a band of words scrolling right to left at a steady pace (CSS only; not tied to scrolling, no pause on hover). Items may have an `href` (the home band links to `/services#<id>`).
  - Screen readers and keyboards get the list once (as links); the moving copies are `aria-hidden` with `tabIndex={-1}` links.
  - Under reduced motion it is a static, wrapped list.
- `src/components/home/`: the home sections. `StackSection` (one sticky layer: `data-stack`, `data-tone` = `hero|paper|alt|sunset|terracotta`, each with light and dark colours, `.stack__inner` and `.stack__veil`), `StackHeights` (client: a `ResizeObserver` keeps each layer's `--h` current), `StackSnap` (client: proximity snapping, see Scrolling), `STACK_SCRIPT` (inline at the end of the stack: sets `--h` before hydration), `HomeIntro`, `FeaturedProjects` (up to `HOME_FEATURED.max` cards), `PartnerSection`, `AboutTeaser` (`MRIDUL_PHOTO`), `HomeReviews` ("Kind words": heading, `ReviewCarousel`, "Read all reviews", then `TrustedStrip`), `ReviewCarousel` (client: one quote at a time, every 7s while on screen and not hovered or focused; arrows, dots, swipe or drag, arrow keys; slides not shown are `inert`; under reduced motion a still list), `HomeCta` (also `ctaKeyframes()`), `BrushText` (`*word*` → brushed `.brush` span) and `PillButton` (`.pill-btn`, tones `ink`/`accent`, `data-magnetic`), and `HomeStrip` (headline over a `FilmStrip`).
- `src/components/SearchOverlay.tsx`: full-screen search; fetches `/search-index.json` once, on first open.
- `src/components/SiteFooter.tsx`: booking headline (Calendly), link row (© plus a "Studio login" link to `/admin`; Reviews, Email, WhatsApp, socials), and the full-width name signature. Takes `settings`; hides links whose setting is empty.
- `src/components/ContactForm.tsx`: client form: validation, honeypot, status messages.
- `src/components/ReviewForm.tsx`: client review form (stars as radios, text with a counter, names, event with suggestions, city, private email, a consent box ticked by default, honeypot, load time for the fill-time check); after sending it scrolls to the top and shows `ThankYou` in place of the intro: "Thank you, *truly*.", a short note, the Google review link when set, "While you're here" with 3 project cards, and "See all the work", "Read other reviews" and Instagram. Uses the contact form's styles.
- `src/components/ReviewQuote.tsx`: `Stars`, `reviewByline()` and `ReviewCard` (a large faint quote mark, stars, words, name, event and city, the project's cover as a small round photo and a link to it).
- `src/components/TrustedStrip.tsx`: the `trusted` setting as logos (36px tall, one tone through a CSS filter, inverted in dark mode) or names in mono caps; 7 or more scroll as a marquee: each copy holds the names 3 times (`REPEAT`), so it is always wider than the screen and the loop has no empty stretch; the second copy and the repeats are `aria-hidden` (still, wrapped and shown once under reduced motion).
- `src/components/MediaImage.tsx`: the only `<img>` for stored photos (takes a `sizes` preset).
- `src/components/SiteChrome.tsx`: the public frame: `getChrome()` (settings and menu categories), `SmoothScroll`, skip link, `SiteHeader`, `<main>`, `SiteFooter`, `BackToTop`, `AdminPill`.
- `src/components/ThemeToggle.tsx`: sun/moon button; which icon and label show is CSS on `html[data-theme]`.
- `src/components/AdminPill.tsx`: fixed bottom-left "Admin"/"Edit project" link, shown only when `localStorage.mp_admin === "1"`. On a project page it reads `data-project-id` from the `<article>` and links to `/admin?project=<id>`.
- `src/lib/theme.ts`: `THEME_SCRIPT`, `setTheme()` (localStorage plus a view-transition crossfade), `currentTheme()`, `ADMIN_FLAG_KEY`.
- `src/components/admin/`: the admin UI (client). `AdminApp` (bar with a light/dark switch (its own theme: `html[data-admin-theme]`, set before paint by `ADMIN_THEME_SCRIPT` in the admin layout from `localStorage.mp_admin_theme`, else the system setting; `admin.css` colours are `--admin-*` tokens with a dark set), "View site", a show/hide toggle for the site's Edit pill, and sign out; "Projects", "Portfolios", "Services", "Home hero", "Reviews" and "Site settings" tabs; views `/admin`, `/admin?project=<id>`, `/admin?view=portfolios`, `/admin?view=services`, `/admin?view=hero`, `/admin?view=reviews` and `/admin?view=settings` via `history.pushState`; once signed in it sets the `mp_admin` flag unless it was hidden here), `ProjectList` (create, publish, home toggle, reorder, delete), `ProjectEditor` (details, publishing, credits, inline new category), `VideoAdder` (paste a YouTube link (watch, youtu.be, shorts, live, embed or an id; `parseYouTubeId()`), optional title, thumbnail preview; the video goes last), `MediaGrid` (reorder, cover, a video's title, "Use in home hero" as a shortcut, with a left/middle/right badge, alt, full width, delete), `Uploader` (drop zone, two files at a time, per-file progress), `resize.ts` (browser resizing), `api.ts` (fetch and XHR upload with progress), `useReorder` (HTML5 drag plus arrow buttons), `ConfirmDialog` (`<dialog>`), `CategoriesEditor` (the Portfolios tab: each category's cover (picked from its own photos, or any, or Automatic = the first published project's cover), name, web address, description, delete (projects are kept, uncategorised), order by drag or arrows; new portfolios), `SettingsEditor` (`ServicesEditor`, the Services tab: the services card (photo/category/price/hide/order); `SettingsEditor`, cards with their own Save: contact, "Your photo" (the About photo: upload one or pick an uploaded photo, click it to set the focus point, previews of the tall and wide crops, or back to the original), social links, about, Trusted by (names, optional links and logos uploaded through `logo.ts`, order), cursor style as radio cards with a small drawing each), `ReviewsEditor` (the Reviews tab: "Ask for a review" with the general link and per-project links (copy, WhatsApp share with `reviewInviteText()`, switch off, delete, review count); the inbox with New/Approved/Hidden/All chips, each review with approve (warns without consent), hide, edit, project, "Show on home" and delete; "Add a review" by hand; the home order; the Google review link), `logo.ts` (a logo's two web copies under `photos/site/<uuid>`, no original; SVGs drawn to a 1200-wide canvas first), `HeroEditor` (the Home hero tab: `HeroPreview` draws the real hero, with the site's `.home-hero` styles, at this window's full size and scales it down to the panel (`--hero-scale`), so the headline and crops match the home page; its slot labels and "Choose photo" are counter-scaled; a Small/Medium/Large headline size switch; three slots, each chosen from `PhotoPicker`, swapped left/right or removed, saved together; warns about draft photos; empty means automatic) and `PhotoPicker` (`<dialog>` grid of every uploaded photo, draft ones marked, load more; optional title; with `categoryId` it opens on that portfolio's photos with a switch to all; `onPick(media, photo)`).
- `src/components/WorkBrowser.tsx` (client): category chips (`?c=`, filtered in the browser), grid/list switch (`localStorage.mp_work_view`), grid cards that tilt (`TiltCard`) and flip through their `peek` photos every 0.8s on hover (loaded on first hover), a list whose rows float their cover (`FloatPreview`). Filtering and switching run in `startTransition` so `<ViewTransition>` animates the cards; each cover is `<ViewTransition name="photo-<slug>" share="morph">`, matching the project page's first photo.
- `src/components/ServicesList.tsx` (client): numbered service names beside a sticky photo panel (`.svc-stage`, from 1000px). The panel crossfades to the hovered service, else the open one, else the one crossing the middle of the screen, with its summary, price and "See the work". Hovering a row sweeps a solid ink fill across it and flips its colours, and dims the rest. A click opens the details (one at a time, `#id` in the URL). Without the panel (below 1000px) the photo shows inside the details.
- `src/components/ServicesFan.tsx` (client): the /services prints: fanned from a stack on load, drifting with the mouse at different depths (fine pointer, no reduced motion), lifting and straightening on hover; each links to `#<service id>`.
- `src/components/fx/` (client effects, no packages; all check `finePointer()`/`reducedMotion()` from `motion.ts`): `PointerFx` (in `SiteChrome`, style from the `cursor` setting, `.fx-pointer[data-style]`: `viewfinder` (the default: a camera focus frame, a circle on the pointer and four corner brackets easing after it, which tighten over a link with the label under them and snap in on click), `crosshair` (two full-screen hairlines meeting at the pointer with an X/Y readout in mono), `ring` (a dot plus a ring easing after it), `blob` (one inverting disc) or `classic` (the system cursor). All drawn white with `mix-blend-mode: difference`; over `data-cursor="view|drag|open"` they show that word and over a link its name (the ring and blob grow to hold it); hidden over text fields; the target is re-read on scroll; state in `html[data-cursor-state]`; `data-magnetic` elements lean up to 8px in every style), `SplitLetters` (server-safe: text as nowrap word boxes of `.hl__ch` letters, plain text for screen readers; `BrushText` uses it, as do the hero lines, the Featured heading and the /work, /services and category titles) and `HoverLetters` (in `SiteChrome`: one pointer listener; letters within 170px lift, lean away and spring back; positions measured lazily after scroll, resize or a page change, only for headlines on screen), `FloatPreview`, `TiltCard`, `CountUp`, `PolaroidPile` (drag, toss with momentum, Shuffle; a click without a drag opens the project), `FilmStrip` (native horizontal scroller plus mouse drag and glide), `Lightbox`, `SignatureName` (footer letters step through Raleway's weights near the cursor) and `RollText` (menu links' letter roll, plain text for screen readers).
- `src/components/`: also `ScrollCue` (home "SCROLL" chevron), `BackToTop` (appears after 600px), `YouTubeFacade` (thumbnail, then nocookie iframe on click) and `useScrolledPast` (scroll-threshold hook).
- `src/lib/images.ts`: `imageUrl()`, `buildSrcSet()`, `variantKey()`, `isImageWidth()`, `IMAGE_WIDTHS`, `IMAGE_SIZES`.
- `src/lib/media/`: `keys.ts` (key formats and validation; `SITE_ASSETS` = `site`, the segment for logos, which needs no project row), `serve.ts` (`serveMedia()`), `upload.ts` (`parseUploadRequest()`, `handleUpload()`, size and type limits).
- `src/lib/admin/`: `auth.ts` (`verifyAdmin()`, `isAdminPath()`), `validate.ts` (admin input parsing, `slugify()`; shared with the UI), `api.ts` (route plumbing: `adminContext()`, `readJson()`, `errorResponse()`, `deletePhotoObjects()`, `publishChange()`, `publishEverything()`).
- `src/lib/types.ts`: `Project`, `Category`, `Media` (`ImageMedia | YouTubeMedia`), `ProjectWithMedia`, `ProjectCard`, `CategoryWithProjects`, `Settings`, `SearchEntry`.
- `src/lib/data/`: the data layer. Pages import only `@/lib/data` (`index.ts`): `getProject`, `listProjects`, `getCategory`, `listCategories`, `getHome` (slides and hero panels), `getChrome` (settings and menu categories), `getSettings` (reads `getChrome`, so it is the same round trip), `getSearchIndex`, `listProjectSlugs`, `listCategorySlugs`, each wrapped in React `cache()`.
  - `db.ts`: `getDb()` via `getCloudflareContext({ async: true })` (works in the Worker, `next dev` and `next build`).
  - `queries.ts`: all SQL, each function one round trip (`db.batch` for several statements). Takes a `Db` so tests can run it on SQLite.
  - `mappers.ts`: rows to types (JSON parsing, 0/1 to boolean, bad values to safe defaults). `related.ts`: `pickRelated()`. `seed-sql.ts`: content to seed SQL.
  - `admin.ts`: admin reads and writes (drafts included): list, get, create, update, delete, reorder, media add/update/delete/reorder, categories, `adminGetHero()`/`adminSetHero()` (`HERO_MAX` 3, photos only), and `adminPublishState()` (slug, status, category and the projects whose related row lists it).
  - `sqlite-test-db.ts` + `node-sqlite.d.ts`: test-only in-memory SQLite (Node's `node:sqlite`) with the real migrations and seed.
- `src/lib/revalidate.ts`: `revalidateContent(paths, {layout})` and `pathsForProject(project, relatedTo)`.
- `src/lib/search.ts`: `searchProjects()`: every term must match, title matches rank first, ignores accents.
- `src/lib/reviews.ts`: review rules shared by the form, the Worker and the admin: `REVIEW_LIMITS`, `EVENT_TYPES`, `parseReview()`, `looksLikeBot()`, `parseReviewPatch()`, `parseReviewLink()`, `newReviewCode()` (10 characters, no look-alikes), `reviewInviteText()`.
- `src/lib/contact.ts`: `parseContact()` (shared by the client and the Worker), the email text, and header-safe `oneLine()`.
- `src/lib/site-config.ts`: `SITE_NAME`, `SITE_TAGLINE`, `NAV` (includes Services), `HERO_HEADLINE`, the home copy `HOME_INTRO`, `HOME_FEATURED`, `HOME_STRIP`, `HOME_PARTNER`, `HOME_ME`, `HOME_CTA`, `SERVICES_STEPS`, `SERVICES_FAQ` (all placeholder), `MRIDUL_PHOTO` (an `ImageMedia` at `photos/site/mridul.jpg`, the built-in About photo), `aboutPhoto(settings.aboutPhoto)` (the chosen photo, else `MRIDUL_PHOTO`, plus its focus as `--focus` for `object-position`), and `whatsappUrl(settings.whatsapp)`. Contact details and socials are in the `settings` table.
- `src/lib/sample-data.ts`: seed content only: 7 sample projects (6 published, 1 draft), 4 categories and **placeholder** settings.
- `src/lib/scroll-config.ts`: Lenis tuning and scroll thresholds.
- `src/lib/layout-config.ts`: `CAP_IMAGE_HEIGHT`, `PAIR_PORTRAITS`, `PORTRAIT_MAX_RATIO`, `PAIR_MAX_LOOKAHEAD`.
- `src/lib/rows.ts`: `groupMediaRows()`: pairs portraits into rows (pulls the next portrait up when needed).
- `src/lib/*.test.ts`: unit tests.

## Data model
D1 schema (`migrations/0001_init.sql`):
```sql
categories(id TEXT PK, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, description TEXT,
           cover_media_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)
projects(id TEXT PK, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT,
         category_id TEXT → categories(id) ON DELETE SET NULL, client TEXT,
         credits TEXT NOT NULL DEFAULT '[]',           -- JSON [{label, url}]
         cover_media_id TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
         sort_order INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0,1)),
         home_order INTEGER, shoot_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)
media(id TEXT PK, project_id TEXT NOT NULL → projects(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('image','youtube')), r2_key TEXT, youtube_id TEXT,
      width INTEGER, height INTEGER, blur_data TEXT, alt TEXT, title TEXT,
      layout TEXT NOT NULL DEFAULT 'auto' CHECK (layout IN ('auto','full')),
      sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)
      -- CHECKs: an image needs r2_key, width > 0, height > 0; a youtube item needs youtube_id
settings(key TEXT PK, value TEXT NOT NULL)   -- JSON values, keys below
reviews(id TEXT PK, name TEXT NOT NULL, email TEXT, event TEXT, city TEXT, rating INTEGER CHECK (1..5),
        body TEXT NOT NULL, project_id TEXT → projects(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','approved','hidden')),
        featured INTEGER 0/1, sort_order INTEGER, consent INTEGER 0/1,
        source TEXT CHECK (source IN ('form','admin')), link_id TEXT → review_links(id) ON DELETE SET NULL,
        created_at TEXT, updated_at TEXT)
review_links(id TEXT PK, code TEXT UNIQUE NOT NULL, project_id TEXT → projects(id) ON DELETE CASCADE,
             label TEXT, active INTEGER 0/1, created_at TEXT)
INDEX reviews(status, featured, sort_order); reviews(project_id, status)
INDEX projects(status, sort_order); projects(featured, home_order); projects(category_id, sort_order);
      media(project_id, sort_order); categories(sort_order)
```
- **Settings keys:** `whatsapp` `{number, message}`, `calendly_url` (string), `contact_email` (string), `socials` `[{label, url}]`, `about` `{heading, body: string[], facts: [{value, label}], steps: [{title, text}]}`, `cursor` (`viewfinder|crosshair|ring|blob|classic`, default viewfinder; `CURSOR_STYLES` in `types.ts`), `hero_text` (`small|medium|large`, default medium; `HERO_TEXT_SIZES` in `types.ts`; `Settings.heroText`, saved from the Home hero tab), `services` `[{id, name, summary, includes: string[], categorySlug, mediaId (required on save), price, hidden}]` (no row means `DEFAULT_SERVICES` from `src/lib/services.ts`; a saved empty list stays empty), `trusted` `{heading, items: [{id, name, url|null, logo: {r2Key, width, height}|null}]}` (at most 16; logos only under `photos/site/`; a logo taken out is deleted from R2 when saved), `google_review_url` (string, `Settings.googleReviewUrl`), `about_photo` (`{r2Key, width, height, focusX, focusY}` or null; `Settings.aboutPhoto`; an uploaded one lives under `photos/site/` and is deleted from R2 when replaced; a project photo is never deleted), `hero` (media ids for the home hero, left to right, at most 3; read by SQL in `queryHome()` and the admin, not part of `Settings`). A missing or malformed key falls back to an empty default, and the UI hides what's empty.
- **Covers:** a project's cover is `cover_media_id` if it is one of its photos, else its first photo. A category's cover is its `cover_media_id` (any photo, chosen in the Portfolios tab) while that photo's project is published, else its first published project's cover.
- **Home:** `featured = 1` published projects ordered by `home_order` (nulls last), then `sort_order`.
  - **Hero:** the photos in the `hero` setting, left to right, skipping any whose project isn't published.
  - **Hero fallback:** when none are usable, it's automatic: the first 3 featured projects, each by its first portrait photo (width/height ≤ `PORTRAIT_MAX_RATIO`) else its cover, ordered 1st, 3rd, 2nd.
  - **Film strip:** up to 3 photos from each featured project, taken round-robin in home order, at most 12; shown when there are more than 2.
  - `queryHome()` gets the slides, the portraits, the chosen photos (`json_each` on the setting) and the strip in one batch.
- **Cards:** every card has `year` (from `shoot_date`). On /work and category pages the same batch adds `peek`: the first 4 photos per project (`ROW_NUMBER()`), minus the cover, up to 3.
  - The samples set `hero` to three dark photos (`SAMPLE_HERO`).
- **Menu categories:** categories with at least one published project, by `sort_order` (`queryChrome()`, batched with the settings).
- **`r2_key`** names a photo everywhere: `MEDIA_BUCKET` holds `1200/<r2_key>` and `2560/<r2_key>`, `ORIGINALS_BUCKET` holds `<r2_key>` (the uploaded file, its type and filename in R2 metadata). Uploads use `photos/<projectId>/<mediaId>.<webp|jpg>` (the web copies' format); samples use `photos/<projectId>/<file>.jpg` and have no originals.
- Timestamps are ISO-8601 UTC text. Types (`src/lib/types.ts`) are the camelCase of the columns; rows become types only in `mappers.ts`.
- **Local data:** `npm run db:migrate:local && npm run db:seed:local` (state in `.wrangler/state`). Remote: `npx wrangler d1 migrations apply DB --remote` for new migrations. The remote DB was seeded once with `wrangler d1 execute DB --remote --file db/seed.sql`; never run that again on real content (the seed replaces everything).

## Rendering and caching
- **Pages are rendered once, then served from the page cache.** Every page is prerendered at build: `/`, `/services`, `/work`, `/work/[slug]`, `/portfolios`, `/portfolios/[category]`, `/contact`, `/about`, `/review`, `/review/[code]` (active codes), `/reviews` and `/search-index.json`. No page reads headers or cookies.
- **Build-time data:** `next build` reads D1 through wrangler's `getPlatformProxy` (`getCloudflareContext({ async: true })`), which means **local** D1 in `.wrangler/state` for `npm run build`/`preview`. `npm run deploy` and `npm run upload` build with `NEXT_DEV_WRANGLER_ENV=build`, so the deployed cache is prerendered from **remote** D1.
- **The cache:** OpenNext copies the build output into the R2 incremental cache (`NEXT_INC_CACHE_R2_BUCKET`): `preview` into local R2, `deploy` into remote R2. Keys include the build id, so each deploy starts from its own prerendered set. Entries from older builds are orphaned; add an R2 lifecycle rule later.
- **Steady state** (verified with the query log): a request reads the page from R2 and makes 0 `DB` queries, plus **1 small tag-cache read** on `NEXT_TAG_CACHE_D1`. `enableCacheInterception` serves it without booting the Next server.
- **Publishing:** admin writes call `publishChange(before, after)` (`src/lib/admin/api.ts`): for each state that is published, `pathsForProject(state, state.relatedTo)`, before and after the change (so renames, category changes and unpublishing also refresh the old pages). Drafts re-render nothing. Project reordering calls `publishEverything()`, and so does any change where `menuMayChange(before, after)` is true (`src/lib/revalidate.ts`): the project's published category differs before and after (publish, unpublish, delete, or a category change while published). The menu's category list is on every page. Underneath, `revalidateContent(paths)` calls `revalidatePath()`. That writes the paths to the tag cache; the next request for each path re-renders it (layout `getChrome()` + one page batch = 2 round trips) and stores it. Other pages are untouched. There is no queue, because there is no time-based revalidation.
  - Use `pathsForProject(project, relatedTo)` for the full set a project publish affects: its page, `/work`, `/`, `/portfolios`, `/services`, its category page, `/search-index.json`, and the project pages whose "More projects" row lists it.
  - **Reviews:** a change to a review that was or is approved re-renders `pathsForReview()`: `/`, `/reviews` and its project page (old and new when it moves). Reordering the home reviews re-renders `/` and `/reviews`. New and hidden reviews touch nothing. Review links re-render only `/review/<code>`.
  - Settings changes affect the header, footer, contact and about pages: `revalidateContent(["/"], { layout: true })` re-renders everything.
- **Dynamic segments** use `dynamicParams = true`, so a project or category published later renders on its first request without a redeploy. Unknown and draft slugs 404, and the 404 is cached too. Cost: the first request for a never-seen slug renders once (2 round trips).
- **Per-page D1 budget:** at most 2 round trips (the chrome batch of settings and menu categories, plus one page `db.batch` of up to 3 statements), and only when rendering.
- **Search:** `/search-index.json` (slug, title, category, description) is a static route handler, cached and revalidated like a page. The overlay fetches it on first open.
- **Worker-executed routes:** `POST /api/contact`, `/api/admin/*`, and `GET /media/*` (in `worker.ts`, no Next boot; 1 R2 read). Static assets are served by Workers Assets (free, not Worker requests). `public/_headers` makes `/_next/static/*` immutable.
- **Later (needs the custom domain):** the regional cache with `bypassTagCacheOnCacheHit` plus automatic cache purge would remove the per-request tag-cache read.

## Media
- **URL helper (`src/lib/images.ts`):** the only place image URLs are built. There are exactly two widths, `1200 | 2560`; a third fails typecheck and throws at runtime.
  - `sizes` presets: `IMAGE_SIZES` (project column), `FULL_BLEED_SIZES` (`100vw`), `HERO_SIZES` (a third of the width from 768px, else full) and `GRID_SIZES` (two-up cards) and `PAIR_SIZES` (half a portrait pair). Every preset still uses the same 2 widths.
  - Without `NEXT_PUBLIC_MEDIA_BASE` (now): `/media/W/<r2Key>`, served by the Worker from `MEDIA_BUCKET` with `Cache-Control: public, max-age=31536000, immutable` and ETag/304 (keys are never reused). Only the two widths and keys matching `photos/<id>/<file>` are served; never the originals bucket.
  - With it set (after launch): `${base}/W/<r2Key>`, the same objects straight from the bucket's custom domain. No `/cdn-cgi/image/`.
- **Upload pipeline** (admin, `src/components/admin/`):
  1. Checks: JPEG, PNG or WebP; ≤ 100 MB (the Workers request body limit); ≤ 100 MP and ≤ 20,000 px a side.
  2. `createImageBitmap` (applies EXIF orientation), then halving steps on a canvas to 2560 and 1200 wide, never upscaled. WebP at 0.85, or JPEG at 0.85 if the browser can't encode WebP. A 16px JPEG `blur_data`. Output is sRGB: P3 files may shift slightly.
  3. `PUT /api/admin/upload?target=2560|1200|original&key=…` for each file (XHR, for progress). `worker.ts` streams the body into R2 (bytes never parsed; verified with a 60 MB file in preview). Keys must be `photos/<existing project>/<uuid>.<webp|jpg>`; types and `Content-Length` are checked (web copies ≤ 20 MB).
  4. `POST /api/admin/projects/<id>/media` saves the row last (after checking the 1200 copy exists), so a failed upload leaves no row. A failed save can leave unreferenced objects.
  5. Deleting a photo or project removes its rows, then its 3 objects per photo.
- **`<img>` rules:** plain `<img>` with `width`/`height` = the original's pixel size, `srcset` = 1200w + 2560w plus a `sizes` preset. The first image on a page is `eager` with `fetchpriority=high`; the rest are `lazy`. No `next/image`.
- **Project page layout:**
  - One centered column, `--column-max: 1110px`, with `--column-pad: 15px` side padding below 1140px.
  - Items stack in stored order, with `--media-gap: 12px` between them (and between the two photos of a pair).
  - **Portrait pairs** (`PAIR_PORTRAITS`): images with width/height ≤ `PORTRAIT_MAX_RATIO` (0.9) share a row two at a time.
    - A portrait pairs with the next unused portrait. If that one isn't adjacent, it's pulled up beside it from up to `PAIR_MAX_LOOKAHEAD` (6) items ahead; this is the only reordering. With no partner in reach, it stays single. Videos and landscapes never pair.
    - Cells use `flex-grow` = aspect ratio, so both photos get the same height with no crop.
    - With the height cap on, the row is limited to `90vh × (r1 + r2) + gap` wide.
    - A photo with `layout = 'full'` never pairs; portraits pair around it.
    - Below 600px pairs stack. Each half uses `PAIR_SIZES`.
  - No text above the media: the page opens on the first image directly under the header.
  - After the last item comes the title (bold), then the description, client and credit links, centered, small and muted grey. Then three related projects (the next three published in sort order, wrapping) in three columns with uppercase titles.
  - Height cap: when `CAP_IMAGE_HEIGHT` is on, each image is `width: min(100%, 90vh × ratio)` and centered, using the stored ratio `--ar` so space is reserved before load. When it's off, every image is full column width.
  - YouTube items are a 16:9 box at full column width.
- **Covers:** chosen in SQL (see Data model). Sample data picks each project's first landscape photo, since full-screen slides crop portraits badly.
- **Home (a pitch, top to bottom):**
  1. Hero (below).
  2. The intro on paper with drifting colour blobs (`.glow`): mono kicker, big Archivo 800 caps headline with one brushed word, a paragraph, "See how" → `/services`.
  3. The services marquee, then Featured projects on the `alt` tone (warm sand, or near-black in dark mode): up to 4 cards (cover cropped 5:6) in two columns within a 920px grid, the even ones lower, with a short description (`HOME_FEATURED.lede`) under the heading, each card on an offset block in the section accent (ink in light mode, ivory in dark), client (else category) and title over the photo; on hover the photo zooms and darkens a little, the block shifts, and the title tilts in, brushed in ink on a strip of gold tape (readable over the photo and the sand in both themes); the cursor says "View". "View all projects" → `/work`.
  4. Film strip on paper: "Straight off the reel" over a dark contact sheet with sprocket holes, dragged or scrolled sideways; a frame opens its project.
  5. Partner pitch on a sunset gradient (terracotta, rust, blush, cream; no amber or gold), dark type; in dark mode near-black with ember blobs and cream type. "Let's partner up" → `/contact`.
  6. "Kind words" on paper (only when a review is on home or "Trusted by" has a name): one approved, featured review at a time (up to 8, in the admin's order) with stars, name, event and city, its project's cover and "See their story", then "Read all reviews" and the Trusted-by strip.
  7. "Hey! It's me.": `MRIDUL_PHOTO` (cropped to his face) beside a short bio on dark. "About me" → `/about`.
  8. Call to action on terracotta: "Ready for your next ___?", the word rolling up to the next of `HOME_CTA.words` every 1.4s, looping forever (time-based, not tied to scroll). "Let's talk" → `/contact`.
  - Copy lives in `site-config.ts`. The hero's first photo is the page's only eager image.
- **The stack (`.stack` in `globals.css`):**
  - Every layer is at least one screen tall (`min-height: 100lvh`, a flex column whose `.stack__inner` grows and centres shorter content; the hero stays top-aligned), so scrolling shows one section at a time. Inside the stack `.home-pitch` drops its own 100lvh and takes the space left, so a pitch fills exactly one screen. Featured is taller (its cards need it) and "It's me" can be on narrow screens.
  - Every layer is `position: sticky`, so each slides up over the one before. A layer taller than the screen sticks by its bottom edge: `top: min(0px, 100svh − var(--h))`. `--h` (the layer's height) is set by `STACK_SCRIPT` as soon as the HTML is parsed, so this works before hydration, then kept current by `StackHeights`. Full-screen layers are `min-height: 100lvh`, so they still cover the screen when a phone's address bar hides; sticking against `100svh` means a tall layer's bottom is never under the bar.
  - Where `animation-timeline: view()` exists and motion isn't reduced, each layer names a view timeline (`--stack-N`). The layer before it runs `stack-push` on that timeline over the `entry` range: content up 12vh, and a black veil to 0.5. Timelines are named for up to 10 layers; the last layer (`:not(:has(~ .stack__item))`, since scripts follow it) and layer 10 run none, so nothing darkens the final section. No scaling or corner rounding: both let the layer behind show through at the edges. Elsewhere it is a plain sticky stack.
  - Headlines and text use `.reveal` (rise in on `view()`), brushed words wipe in (`brush-wipe`), the "It's me" photo settles from 1.14 zoom.
  - A stuck layer's timelines stop moving, so in-section animations must finish within the `entry` range. Animated boxes use `overflow: clip`, never `hidden`: `hidden` makes the box the timeline's scroller and the animation never runs.
  - The CTA keyframes depend on the word count, so `HomeCta` writes them in a `<style>` (`ctaKeyframes()`). The first word is repeated at the end so the loop is seamless; screen readers get one static sentence, and reduced motion shows the last word, still.
- **Home hero and marquee:**
  - The hero is `100svh` with a 6px gap between panels and a large uppercase Raleway 700 headline; `ScrollCue` sits at the bottom.
  - The marquee under it is a `--footer-bg` band of JetBrains Mono caps in `--accent-on-dark` with `//` separators; one loop takes 48s.
- **Footer:** a dark panel with a dot grid and faint ivory glow (`--footer-accent: #efe9df`). "BOOK A 20-MIN CALL" and a giant "Let's create together. ↗" link to Calendly, then a row with © and Email/WhatsApp/social links. Last, "MRIDUL PAHWA" as an SVG `<text>` with `textLength=1000`, so it spans the footer width at any size, with full letters inside the footer padding and a soft fade.
- **Favicon:** `public/favicon.svg`, an "MP" monogram drawn as paths, in white on a black rounded square.
- **Colours and theme:**
  - Tokens in `globals.css`: `--background` (paper `#f4f1ec` / darkroom `#0e0d0c`), `--surface`, `--foreground`, `--soft`, `--muted`, `--line`, `--line-strong`, `--placeholder`, `--accent` (ink `#1c1a18` / ivory `#efe9df`), `--brush` (muted gold `#a8834f` / `#c9a46a`, used only by the hand-brushed `.brush` words), `--danger`, `--footer-bg`, `--accent-on-dark` (ivory on the always-dark marquee and hero), `--menu-bg`/`--menu-ink`/`--menu-soft`/`--menu-line`/`--menu-hover`/`--menu-backdrop` (the menu, per theme). The palette is ivory and ink: the photos carry the colour, and gold appears only on brushed words. Tailwind exposes `foreground`, `muted`, `line` and `accent`.
  - The theme is `data-theme` on `<html>`. It comes from `localStorage.theme`, else the system setting, and follows system changes until the visitor picks one.
  - The footer is dark in both themes. The admin is always light (`.admin` sets its own colours).
- **Header:** see `SiteHeader` above.
  - **Name:** an extra-wide, heavy wordmark (Archivo, `wdth` 125, weight 800). Its size is `--logo-size`: `clamp(26px, 4.2vw, 68px)`, 24px when condensed, 21px on phones.
  - **Tagline:** under the name, in JetBrains Mono 700, tracked caps.
  - **Alignment:** the socials and the actions are one name-line high (`--logo-size × 0.9`), so they centre on the name. Their sizes follow `--side-size`.
  - **Menu button:** a solid disc in the header's text colour with the burger cut out.
  - **Home:** over the hero, the header has no shade until it condenses, so the ivory frame shows.

## Contact
- `/contact` has three ways to get in touch: "Book a call" (opens Calendly in a new tab), "Chat on WhatsApp" (a `wa.me/<number>?text=…` link) and the enquiry form (name, email, optional phone and shoot type, message).
- The form is validated on the client and again in the Worker with the same `parseContact()`.
- **Spam:** the form has a hidden `website` honeypot. When it's filled, the Worker returns a fake success and sends nothing. Turnstile is a later option if spam appears.
- **Sending:** `env.SEND_EMAIL.send({from, to, replyTo: visitor, subject, text})`, plain text only. Name and subject go through `oneLine()` so a visitor can't inject email headers. When the binding or vars are missing, the Worker returns 503 with a "use WhatsApp" message.
- **Locally:** wrangler and miniflare save sent emails under `.wrangler/tmp/email/`; nothing is delivered.
- **Before deploy:** turn on Email Routing for the domain, verify Mridul's address as a destination, set `CONTACT_TO_EMAIL` to it and `CONTACT_FROM_EMAIL` to an address on the domain, and optionally restrict the binding with `destination_address`.

## Scrolling
- A refresh starts at the top: `SmoothScroll` marks the history entry `scrollRestoration = "manual"` on `pagehide` and scrolls to 0 on a reload (unless the URL has a #hash). Back and forward inside the site keep their position.
- Lenis runs on the window (`SmoothScroll`, client component in the root layout). Tuning is in `src/lib/scroll-config.ts`: `lerp 0.07`, `wheelMultiplier 0.9`, native touch, `anchors: true`, `autoRaf`.
- Lenis's CSS (`lenis/dist/lenis.css`) is imported. Keyboard scrolling stays native. Sticky positioning and native `scroll` events keep working.
- `prefers-reduced-motion: reduce` means Lenis isn't created (native scroll), and it reacts if the setting changes.
- **Home snapping (`StackSnap`):** the home sections are a little sticky. When the wheel or trackpad stops within `STACK_SNAP.distanceThreshold` (28% of the screen) of a section's resting position, Lenis Snap (`lenis/snap`, part of the installed `lenis`, loaded only on home) eases it the rest of the way; farther away nothing happens. Resting positions come from the flow (each layer starts where the previous ones end), since sticky layers' rects move; a layer taller than the screen also gets its end, so its middle reads freely. Recomputed when a layer resizes. Only with a fine pointer and Lenis: touch keeps native momentum, and reduced motion has no snapping. Keyboard and scrollbar dragging don't snap.
- `useSmoothScroll()` exposes `stop()` and `start()`, used by the lightbox. Under native scroll these lock and unlock `html` overflow. It also exposes `scrollTo()`.

## Auth
- **Cloudflare Access** (one-time email code) protects the **whole** workers.dev address until launch (only Shubh, Mridul and anyone added can see the site), enabled from the Worker's Domains & Routes settings. Verified: every path, `/media/*` included, redirects to the Access login, and a forged token is stopped by Access. At launch: public pages on the domain, Access only on `<domain>/admin*` and `/api/admin*`, `workers_dev` and `preview_urls` off.
- **Token check:** `verifyAdmin()` (`src/lib/admin/auth.ts`) verifies `Cf-Access-Jwt-Assertion` with `jose` (RS256, issuer `https://<ACCESS_TEAM_DOMAIN>`, audience `ACCESS_AUD`, keys from `/cdn-cgi/access/certs`, cached per isolate). It runs in `worker.ts` for every admin path and again in every `/api/admin/*` handler. Missing config → 503 (fails closed); bad or missing token → 401.
- **Email allowlist:** the token's email must also be in `ADMIN_EMAILS` (a Worker **secret**, comma-separated, case ignored; set with `npx wrangler secret put ADMIN_EMAILS`), else 403. So a widened Access policy still can't let anyone else in. Empty or unset → 503 for everyone (fails closed). The Access policy itself should allow exactly the same emails.
- **Way in for the client:** the footer's "Studio login" link (every page), and the "Edit" pill on devices where the admin has been opened. Neither is a security control: Access guards `/admin`.
- **Dev bypass:** `ADMIN_DEV_EMAIL` (`.dev.vars` only) signs you in, but only when the request host is `localhost`, `127.0.0.1` or `[::1]`.
- **Uploads** go through the Worker with the bucket bindings: no R2 API token, presigned URLs or bucket CORS.

## Free-tier limits
| Limit | Free | Our guard |
| --- | --- | --- |
| Worker size | 3 MB gzip | currently **≈1.25 MB** gzip (1,249 KiB, deployed 2026-12-08); no heavy dependencies |
| CPU per request | 10 ms | static or cached public pages |
| Requests | 100k a day | static assets don't count; until launch each photo view is 1 Worker request (`/media/*`, browser-cached for a year) |
| Image resizes | 5,000 unique a month | not used: the browser makes both copies at upload |
| D1 | 5M rows read and 100k written a day; 50 queries per request | indexes; ≤2 round trips per render, 0 app queries on cache hits; 1 tag-cache read per hit |
| R2 (page cache) | 10 GB; 1M writes, 10M reads a month | 1 read per page hit (100k/day ≈ 3M/month) |
| R2 (photos) | 10 GB-month shared by all buckets | originals (~25 MB each) + 2 web copies (~1–3 MB); about $0.015/GB beyond |
| Static asset file | 25 MiB each | originals never go in `public/` |

## Status and next steps
**Built:** everything in the Overview, plus Lenis, the image helper, portrait pairing, D1 with migrations and seed, the data layer, the R2 page cache with on-demand revalidation, the admin with browser-resized photo uploads and site settings, the interactive pages and effects, reviews (form, links, admin inbox, home, project pages, /reviews) and the Trusted-by strip, and 168 unit tests. Verified locally (`next dev` UI in a browser: create, upload 13–19 MB files, cover, alt, full width, reorder by arrows, publish, delete; preview: 60 MB streamed upload, publish re-renders only the affected pages, admin fails closed without Access). Not tested: drag-and-drop reordering by mouse, upload CPU time on the real Worker.

**Next:**
- **Before the next deploy:** `npx wrangler secret put ADMIN_EMAILS` with Mridul's and Shubh's login emails; without it every admin request gets 503. Set the Access policy to exactly those emails.
0. Reviews are live (migration 0002 applied remotely and deployed 2026-12-08). The remote DB has no sample reviews and no Trusted-by names; add them in the admin. Consider Turnstile on `/review` once the domain exists, if spam appears.
1. Signed-in check on the live site: upload a real photo and confirm CPU time for the upload `PUT` and `/media` GETs with `wrangler tail` (deployed 2026-12-06 with the admin, Access on, both photo buckets created, samples uploaded, `REVALIDATE_SECRET` deleted).
2. Custom domain: attach it to the Worker, attach `media.<domain>` to `mridul-portfolio-media` and set `NEXT_PUBLIC_MEDIA_BASE`, narrow Access to `/admin*` and `/api/admin*`, set `"workers_dev": false`, `"preview_urls": false` and `metadataBase`.
3. Admin extras: home-slide order.
4. SEO extras (`sitemap.xml`, `robots.txt`).
5. Replace the placeholder settings (WhatsApp, Calendly, email, socials, about) and the `wrangler.jsonc` contact vars.
6. Set `metadataBase` once the domain is known; the build currently warns about it.
7. Rename the Worker if the client wants a different name. It is currently `mridul-portfolio` in `wrangler.jsonc` and `package.json`.
8. Design ideas not built yet: grain, blur-up photos, a "Next project" panel, testimonials. Not tested in a real browser: the cover-to-project morph (needs a prefetched production page), pinch zoom in the lightbox (double-tap zoom only).

**TODO when the domain goes live:** set `"workers_dev": false` and `"preview_urls": false` in `wrangler.jsonc`. Until then Access covers the whole workers.dev address; after the move, either one left on would bypass the `/admin`-only Access app on the domain.
