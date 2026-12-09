/**
 * D1 rows -> app types. Pure functions, no I/O, so they are unit-tested
 * directly. Bad JSON or unexpected values fall back to safe defaults instead of
 * throwing: one malformed row must not take a page down.
 */
import type {
	AboutPhoto,
	Category,
	CategoryRef,
	Credit,
	CursorStyle,
	ImageMedia,
	Media,
	MediaLayout,
	Project,
	ProjectCard,
	ServiceItem,
	Settings,
	SocialLink,
	HomeVideo,
	StripWord,
	TrustedContent,
	TrustedItem,
} from "../types";
import { CURSOR_STYLES, HERO_HEADLINE_LINES, isHeroTextSize } from "../types.ts"; // .ts: reached from scripts/seed.mts (plain Node)
import { DEFAULT_SERVICES } from "../services.ts"; // .ts: reached from scripts/seed.mts (plain Node)
import { HERO_HEADLINE, SITE_NAME, SITE_TAGLINE } from "../site-config.ts";

// ---------- raw row shapes (as D1 returns them) ----------

export interface CategoryRow {
	id: string;
	slug: string;
	name: string;
	description: string | null;
	cover_media_id: string | null;
	sort_order: number;
	created_at: string;
}

/** `projects.*` plus the joined category (`cat_slug`, `cat_name`). */
export interface ProjectRow {
	id: string;
	slug: string;
	title: string;
	description: string | null;
	category_id: string | null;
	cat_slug: string | null;
	cat_name: string | null;
	client: string | null;
	credits: string | null;
	cover_media_id: string | null;
	status: string;
	sort_order: number;
	featured: number;
	home_order: number | null;
	shoot_date: string | null;
	created_at: string;
	updated_at: string;
}

export interface MediaRow {
	id: string;
	project_id: string;
	kind: string;
	r2_key: string | null;
	youtube_id: string | null;
	width: number | null;
	height: number | null;
	blur_data: string | null;
	alt: string | null;
	title: string | null;
	layout: string | null;
	sort_order: number;
	created_at: string;
}

/** A card query row: a few project columns, the category, and the cover photo prefixed `cv_`. */
export interface ProjectCardRow {
	id: string;
	slug: string;
	title: string;
	client: string | null;
	category_id: string | null;
	cat_slug: string | null;
	cat_name: string | null;
	shoot_date: string | null;
	cv_id: string | null;
	cv_r2_key: string | null;
	cv_width: number | null;
	cv_height: number | null;
	cv_blur_data: string | null;
	cv_alt: string | null;
	cv_layout: string | null;
	cv_sort_order: number | null;
	cv_created_at: string | null;
}

export interface SettingRow {
	key: string;
	value: string;
}

// ---------- helpers ----------

export function parseJson(text: string | null | undefined): unknown {
	if (text == null || text === "") return undefined;
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** `[{label, url}]` from JSON text; entries missing either field are dropped. */
export function parseLinks(text: string | null | undefined): Credit[] {
	const v = parseJson(text);
	if (!Array.isArray(v)) return [];
	return v.flatMap((e) => {
		if (!isObject(e)) return [];
		const label = str(e.label)?.trim();
		const url = str(e.url)?.trim();
		return label && url ? [{ label, url }] : [];
	});
}

const toLayout = (v: string | null | undefined): MediaLayout => (v === "full" ? "full" : "auto");

function categoryRef(id: string | null, slug: string | null, name: string | null): CategoryRef | null {
	return id && slug && name ? { id, slug, name } : null;
}

// ---------- mappers ----------

export function rowToCategory(r: CategoryRow): Category {
	return {
		id: r.id,
		slug: r.slug,
		name: r.name,
		description: r.description,
		coverMediaId: r.cover_media_id,
		sortOrder: r.sort_order,
		createdAt: r.created_at,
	};
}

export function rowToProject(r: ProjectRow): Project {
	return {
		id: r.id,
		slug: r.slug,
		title: r.title,
		description: r.description,
		categoryId: r.category_id,
		category: categoryRef(r.category_id, r.cat_slug, r.cat_name),
		client: r.client,
		credits: parseLinks(r.credits),
		coverMediaId: r.cover_media_id,
		status: r.status === "published" ? "published" : "draft",
		sortOrder: r.sort_order,
		featured: r.featured === 1,
		homeOrder: r.home_order,
		shootDate: r.shoot_date,
		createdAt: r.created_at,
		updatedAt: r.updated_at,
	};
}

/** Returns null for a row that can't be shown (unknown kind, image without a key or size, video without an id). */
export function rowToMedia(r: MediaRow): Media | null {
	const base = { id: r.id, projectId: r.project_id, sortOrder: r.sort_order, createdAt: r.created_at };
	if (r.kind === "image") {
		if (!r.r2_key || !r.width || !r.height || r.width <= 0 || r.height <= 0) return null;
		return {
			...base,
			kind: "image",
			r2Key: r.r2_key,
			width: r.width,
			height: r.height,
			blurData: r.blur_data,
			alt: r.alt,
			layout: toLayout(r.layout),
		};
	}
	if (r.kind === "youtube") {
		if (!r.youtube_id) return null;
		return { ...base, kind: "youtube", youtubeId: r.youtube_id, title: r.title };
	}
	return null;
}

export function rowsToMedia(rows: MediaRow[]): Media[] {
	return rows.map(rowToMedia).filter((m): m is Media => m !== null);
}

function coverFromCardRow(r: ProjectCardRow, projectId: string): ImageMedia | null {
	if (!r.cv_id) return null;
	const m = rowToMedia({
		id: r.cv_id,
		project_id: projectId,
		kind: "image",
		r2_key: r.cv_r2_key,
		youtube_id: null,
		width: r.cv_width,
		height: r.cv_height,
		blur_data: r.cv_blur_data,
		alt: r.cv_alt,
		title: null,
		layout: r.cv_layout,
		sort_order: r.cv_sort_order ?? 0,
		created_at: r.cv_created_at ?? "",
	});
	return m?.kind === "image" ? m : null;
}

export function rowToProjectCard(r: ProjectCardRow): ProjectCard {
	return {
		id: r.id,
		slug: r.slug,
		title: r.title,
		client: r.client || null,
		category: categoryRef(r.category_id, r.cat_slug, r.cat_name),
		cover: coverFromCardRow(r, r.id),
		year: /^\d{4}/.test(r.shoot_date ?? "") ? r.shoot_date!.slice(0, 4) : null,
		peek: [],
	};
}

// ---------- settings ----------

/** Used for any missing or malformed key. Keep these neutral: they render on the public site. */
export const DEFAULT_SETTINGS: Settings = {
	siteName: SITE_NAME,
	tagline: SITE_TAGLINE,
	heroHeadline: [...HERO_HEADLINE],
	strip: null,
	homeVideo: null,
	whatsapp: { number: "", message: "" },
	calendlyUrl: "",
	contactEmail: "",
	socials: [],
	about: { heading: "About", body: [], facts: [], steps: [] },
	// Until the admin saves a list, the placeholder services show (the site needs some).
	services: DEFAULT_SERVICES,
	cursor: "viewfinder",
	heroText: "medium",
	trusted: { heading: "Trusted by", items: [] },
	googleReviewUrl: "",
	aboutPhoto: null,
};

/** Settings field -> its row key in the `settings` table. */
export const SETTING_KEYS = {
	siteName: "site_name",
	tagline: "site_tagline",
	heroHeadline: "hero_headline",
	strip: "services_strip",
	homeVideo: "home_video",
	whatsapp: "whatsapp",
	calendlyUrl: "calendly_url",
	contactEmail: "contact_email",
	socials: "socials",
	about: "about",
	services: "services",
	cursor: "cursor",
	heroText: "hero_text",
	trusted: "trusted",
	googleReviewUrl: "google_review_url",
	aboutPhoto: "about_photo",
} as const satisfies Record<keyof Settings, string>;

const SERVICE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Stored services -> clean items. Entries without a name or a valid unique id are dropped. */
export function parseServices(v: unknown): ServiceItem[] {
	if (!Array.isArray(v)) return [];
	const seen = new Set<string>();
	return v.flatMap((e): ServiceItem[] => {
		if (!isObject(e)) return [];
		const name = str(e.name)?.trim();
		const id = str(e.id);
		if (!name || !id || !SERVICE_ID_RE.test(id) || seen.has(id)) return [];
		seen.add(id);
		const opt = (x: unknown) => str(x)?.trim() || null;
		return [
			{
				id,
				name,
				summary: str(e.summary)?.trim() ?? "",
				includes: Array.isArray(e.includes) ? e.includes.flatMap((x) => (typeof x === "string" && x.trim() ? [x.trim()] : [])) : [],
				categorySlug: opt(e.categorySlug),
				mediaId: opt(e.mediaId),
				price: opt(e.price),
				hidden: e.hidden === true,
			},
		];
	});
}

function pairs<K extends string>(v: unknown, a: K, b: K): Record<K, string>[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((e) => {
		if (!isObject(e)) return [];
		const x = str(e[a])?.trim();
		const y = str(e[b])?.trim();
		return x && y ? [{ [a]: x, [b]: y } as Record<K, string>] : [];
	});
}

const LOGO_KEY_RE = /^photos\/site\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;
/** Any servable photo key (same rule as src/lib/media/keys.ts). */
const PHOTO_KEY_RE = /^photos\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;

const percent = (v: unknown, fallback: number) => {
	const n = Number(v);
	return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback;
};

/** Stored band words -> clean list (no text, no word), or null (automatic: the services). */
export function parseStrip(v: unknown): StripWord[] | null {
	if (!Array.isArray(v)) return null;
	return v.flatMap((e): StripWord[] => {
		if (!isObject(e)) return [];
		const text = str(e.text)?.trim();
		if (!text) return [];
		const id = str(e.serviceId);
		return [{ text, serviceId: id && SERVICE_ID_RE.test(id) ? id : null }];
	});
}

/** The home video's keys (same rules as VIDEO_KEY in src/lib/media/keys.ts; the poster is a site photo). */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const HOME_VIDEO_KEY_RE = new RegExp(`^photos/site/${UUID}\\.mp4$`);
const POSTER_KEY_RE = new RegExp(`^photos/site/${UUID}\\.(webp|jpg)$`);

const positive = (v: unknown) => (Number(v) > 0 && Number.isFinite(Number(v)) ? Number(v) : 0);

/** Stored home video -> clean value, or null (none, or not usable: the section stays hidden). */
export function parseHomeVideo(v: unknown): HomeVideo | null {
	if (!isObject(v) || !isObject(v.video) || !isObject(v.poster)) return null;
	const { video, poster } = v;
	if (typeof video.r2Key !== "string" || !HOME_VIDEO_KEY_RE.test(video.r2Key)) return null;
	if (typeof poster.r2Key !== "string" || !POSTER_KEY_RE.test(poster.r2Key)) return null;
	const [vw, vh, duration, pw, ph] = [video.width, video.height, video.duration, poster.width, poster.height].map(positive);
	if (!vw || !vh || !duration || !pw || !ph) return null;
	return {
		video: { r2Key: video.r2Key, width: Math.round(vw), height: Math.round(vh), duration: Math.round(duration * 10) / 10 },
		poster: { r2Key: poster.r2Key, width: Math.round(pw), height: Math.round(ph) },
		caption: (str(v.caption) ?? "").trim().slice(0, 40),
		heading: (str(v.heading) ?? "").trim().slice(0, 80),
		text: (str(v.text) ?? "").trim().slice(0, 200),
		sound: v.sound === true,
		enabled: v.enabled !== false,
	};
}

/** Stored About photo -> clean value, or null (use the built-in photo). */
export function parseAboutPhoto(v: unknown): AboutPhoto | null {
	if (!isObject(v)) return null;
	const { r2Key, width, height } = v;
	if (typeof r2Key !== "string" || !PHOTO_KEY_RE.test(r2Key) || r2Key.includes("..")) return null;
	if (!(Number(width) > 0) || !(Number(height) > 0)) return null;
	return { r2Key, width: Math.round(Number(width)), height: Math.round(Number(height)), focusX: percent(v.focusX, 50), focusY: percent(v.focusY, 40) };
}

/** Stored "Trusted by" content -> clean items (no name, no item; a bad logo is dropped, the name stays). */
export function parseTrusted(v: Record<string, unknown>): TrustedContent {
	const heading = str(v.heading)?.trim() || DEFAULT_SETTINGS.trusted.heading;
	const items = (Array.isArray(v.items) ? v.items : []).flatMap((e): TrustedItem[] => {
		if (!isObject(e)) return [];
		const name = str(e.name)?.trim();
		const id = str(e.id);
		if (!name || !id) return [];
		const l = isObject(e.logo) ? e.logo : null;
		const logo =
			l && typeof l.r2Key === "string" && LOGO_KEY_RE.test(l.r2Key) && Number(l.width) > 0 && Number(l.height) > 0
				? { r2Key: l.r2Key, width: Number(l.width), height: Number(l.height) }
				: null;
		const url = str(e.url)?.trim() || null;
		return [{ id, name, url: url && /^https:\/\//.test(url) ? url : null, logo }];
	});
	return { heading, items };
}

export function parseSettings(rows: SettingRow[]): Settings {
	const raw = new Map(rows.map((r) => [r.key, parseJson(r.value)]));
	const s: Settings = structuredClone(DEFAULT_SETTINGS);

	const wa = raw.get("whatsapp");
	if (isObject(wa)) {
		const number = str(wa.number)?.replace(/\D/g, "");
		if (number) s.whatsapp.number = number;
		const message = str(wa.message);
		if (message !== undefined) s.whatsapp.message = message;
	}

	const calendly = str(raw.get("calendly_url"));
	if (calendly) s.calendlyUrl = calendly;

	const email = str(raw.get("contact_email"));
	if (email) s.contactEmail = email;

	const socials = raw.get("socials");
	if (Array.isArray(socials)) s.socials = parseLinks(JSON.stringify(socials)) as SocialLink[];

	const about = raw.get("about");
	if (isObject(about)) {
		const heading = str(about.heading);
		if (heading) s.about.heading = heading;
		const body = about.body;
		if (Array.isArray(body)) s.about.body = body.filter((p): p is string => typeof p === "string" && p.trim() !== "");
		else if (typeof body === "string" && body.trim()) s.about.body = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
		s.about.facts = pairs(about.facts, "value", "label");
		s.about.steps = pairs(about.steps, "title", "text");
	}

	const services = raw.get("services");
	if (Array.isArray(services)) s.services = parseServices(services);

	const trusted = raw.get("trusted");
	if (isObject(trusted)) s.trusted = parseTrusted(trusted);

	s.aboutPhoto = parseAboutPhoto(raw.get("about_photo"));

	const google = str(raw.get("google_review_url"));
	if (google) s.googleReviewUrl = google;

	const cursor = raw.get("cursor");
	if ((CURSOR_STYLES as readonly unknown[]).includes(cursor)) s.cursor = cursor as CursorStyle;

	const heroText = raw.get("hero_text");
	if (isHeroTextSize(heroText)) s.heroText = heroText;

	const name = str(raw.get("site_name"))?.trim();
	if (name) s.siteName = name;
	const tagline = str(raw.get("site_tagline"));
	if (tagline !== undefined) s.tagline = tagline.trim();
	const headline = raw.get("hero_headline");
	if (Array.isArray(headline)) {
		const lines = headline.flatMap((l) => (typeof l === "string" && l.trim() ? [l.trim()] : [])).slice(0, HERO_HEADLINE_LINES);
		if (lines.length > 0) s.heroHeadline = lines;
	}
	s.strip = parseStrip(raw.get("services_strip"));
	s.homeVideo = parseHomeVideo(raw.get("home_video"));

	return s;
}
