/**
 * D1 rows -> app types. Pure functions, no I/O, so they are unit-tested
 * directly. Bad JSON or unexpected values fall back to safe defaults instead of
 * throwing: one malformed row must not take a page down.
 */
import type {
	Category,
	CategoryRef,
	Credit,
	ImageMedia,
	Media,
	MediaLayout,
	Project,
	ProjectCard,
	ServiceItem,
	Settings,
	SocialLink,
} from "../types";
import { DEFAULT_SERVICES } from "../services.ts"; // .ts: reached from scripts/seed.mts (plain Node)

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
	whatsapp: { number: "", message: "" },
	calendlyUrl: "",
	contactEmail: "",
	socials: [],
	about: { heading: "About", body: [], facts: [], steps: [] },
	// Until the admin saves a list, the placeholder services show (the site needs some).
	services: DEFAULT_SERVICES,
};

/** Settings field -> its row key in the `settings` table. */
export const SETTING_KEYS = {
	whatsapp: "whatsapp",
	calendlyUrl: "calendly_url",
	contactEmail: "contact_email",
	socials: "socials",
	about: "about",
	services: "services",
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

	return s;
}
