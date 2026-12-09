/**
 * Admin input -> clean values. Pure and shared by the admin UI (to show errors
 * early) and the API (the real check). Unknown fields are ignored.
 */
import { parseAboutPhoto, parseHomeVideo } from "../data/mappers";
import { CURSOR_STYLES, HERO_HEADLINE_LINES, HOME_VIDEO_LIMITS, isHeroTextSize, type CursorStyle, type Credit, type MediaLayout, type ProjectStatus, type Settings } from "../types";

export type Errors = Record<string, string>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** Site assets (logos): uploaded under `photos/site/<uuid>.<webp|jpg>`, no media row. */
export const SITE_ASSET_KEY_RE = /^photos\/site\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;

/** "Late Summer Light!" -> "late-summer-light". Accents are dropped, not lost: é -> e. */
export function slugify(text: string): string {
	return text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80)
		.replace(/-+$/, "");
}

function text(v: unknown, max: number): string | null | undefined {
	if (v === undefined) return undefined;
	if (v === null) return null;
	if (typeof v !== "string") return undefined;
	const t = v.trim();
	return t === "" ? null : t.slice(0, max);
}

function isHttpUrl(s: string): boolean {
	try {
		const u = new URL(s);
		return u.protocol === "https:" || u.protocol === "http:";
	} catch {
		return false;
	}
}

export interface ProjectPatch {
	title?: string;
	slug?: string;
	description?: string | null;
	categoryId?: string | null;
	client?: string | null;
	credits?: Credit[];
	shootDate?: string | null;
	status?: ProjectStatus;
	featured?: boolean;
	coverMediaId?: string | null;
}

/** Only the fields present are returned; `errors` is keyed by field. */
export function parseProjectPatch(raw: unknown): { data: ProjectPatch; errors: Errors } {
	const data: ProjectPatch = {};
	const errors: Errors = {};
	if (!isObject(raw)) return { data, errors: { form: "Invalid request." } };

	if ("title" in raw) {
		const t = text(raw.title, 200);
		if (!t) errors.title = "Title is required.";
		else data.title = t;
	}
	if ("slug" in raw) {
		const s = typeof raw.slug === "string" ? raw.slug.trim().toLowerCase() : "";
		if (!SLUG_RE.test(s) || s.length > 80) errors.slug = "Use lowercase letters, numbers and single dashes.";
		else data.slug = s;
	}
	if ("description" in raw) {
		const d = text(raw.description, 5000);
		if (d !== undefined) data.description = d;
	}
	if ("client" in raw) {
		const c = text(raw.client, 200);
		if (c !== undefined) data.client = c;
	}
	if ("categoryId" in raw) {
		if (raw.categoryId === null || raw.categoryId === "") data.categoryId = null;
		else if (typeof raw.categoryId === "string" && ID_RE.test(raw.categoryId)) data.categoryId = raw.categoryId;
		else errors.categoryId = "Unknown category.";
	}
	if ("coverMediaId" in raw) {
		if (raw.coverMediaId === null || raw.coverMediaId === "") data.coverMediaId = null;
		else if (typeof raw.coverMediaId === "string" && ID_RE.test(raw.coverMediaId)) data.coverMediaId = raw.coverMediaId;
		else errors.coverMediaId = "Unknown photo.";
	}
	if ("shootDate" in raw) {
		if (raw.shootDate === null || raw.shootDate === "") data.shootDate = null;
		else if (typeof raw.shootDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.shootDate) && !Number.isNaN(Date.parse(raw.shootDate))) {
			data.shootDate = raw.shootDate;
		} else errors.shootDate = "Use a date like 2026-12-06.";
	}
	if ("status" in raw) {
		if (raw.status === "draft" || raw.status === "published") data.status = raw.status;
		else errors.status = "Status must be draft or published.";
	}
	if ("featured" in raw) {
		if (typeof raw.featured === "boolean") data.featured = raw.featured;
		else errors.featured = "Featured must be true or false.";
	}
	if ("credits" in raw) {
		if (!Array.isArray(raw.credits) || raw.credits.length > 30) {
			errors.credits = "Invalid credits.";
		} else {
			const credits: Credit[] = [];
			raw.credits.forEach((c, i) => {
				if (!isObject(c)) return;
				const label = text(c.label, 120);
				const url = text(c.url, 500);
				if (!label && !url) return; // empty row
				if (!label) errors[`credits.${i}.label`] = "Add a label.";
				else if (!url || !isHttpUrl(url)) errors[`credits.${i}.url`] = "Use a full link starting with https://";
				else credits.push({ label, url });
			});
			data.credits = credits;
		}
	}
	return { data, errors };
}

export interface MediaPatch {
	alt?: string | null;
	layout?: MediaLayout;
	/** A video's title (shown as its label and to screen readers). */
	title?: string | null;
}

export function parseMediaPatch(raw: unknown): { data: MediaPatch; errors: Errors } {
	const data: MediaPatch = {};
	const errors: Errors = {};
	if (!isObject(raw)) return { data, errors: { form: "Invalid request." } };
	if ("alt" in raw) {
		const a = text(raw.alt, 500);
		if (a !== undefined) data.alt = a;
	}
	if ("layout" in raw) {
		if (raw.layout === "auto" || raw.layout === "full") data.layout = raw.layout;
		else errors.layout = "Layout must be auto or full.";
	}
	if ("title" in raw) {
		const t = text(raw.title, 200);
		if (t !== undefined) data.title = t;
	}
	return { data, errors };
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"]);

/**
 * A YouTube link (watch, youtu.be, shorts, live, embed) or a bare 11-character
 * id -> the video id, or null. Shared by the admin form and the route.
 */
export function parseYouTubeId(input: string): string | null {
	const s = input.trim();
	if (YOUTUBE_ID_RE.test(s)) return s;
	let url: URL;
	try {
		url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
	} catch {
		return null;
	}
	if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
	const parts = url.pathname.split("/").filter(Boolean);
	const id =
		url.hostname.endsWith("youtu.be") ? parts[0] : parts[0] === "watch" || parts.length === 0 ? url.searchParams.get("v") : ["shorts", "live", "embed", "v"].includes(parts[0]) ? parts[1] : null;
	return id && YOUTUBE_ID_RE.test(id) ? id : null;
}

export interface NewVideo {
	youtubeId: string;
	title: string | null;
}

/** POST body for a video: {kind: "youtube", url, title?}. */
export function parseNewVideo(raw: unknown): { data?: NewVideo; error?: string } {
	if (!isObject(raw) || typeof raw.url !== "string") return { error: "Paste a YouTube link." };
	const youtubeId = parseYouTubeId(raw.url);
	if (!youtubeId) return { error: "That isn't a YouTube video link." };
	return { data: { youtubeId, title: text(raw.title, 200) ?? null } };
}

export interface NewImage {
	id: string;
	r2Key: string;
	width: number;
	height: number;
	blurData: string | null;
	alt: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The row the browser saves after its three uploads finished. */
export function parseNewImage(raw: unknown, projectId: string): { data?: NewImage; error?: string } {
	if (!isObject(raw)) return { error: "Invalid request." };
	const { id, r2Key, width, height, blurData, alt } = raw;
	if (typeof id !== "string" || !UUID_RE.test(id)) return { error: "Bad id." };
	if (typeof r2Key !== "string" || !new RegExp(`^photos/${projectId}/${id}\\.(webp|jpg)$`).test(r2Key)) {
		return { error: "Bad key." };
	}
	const okSize = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 20000;
	if (!okSize(width) || !okSize(height)) return { error: "Bad size." };
	const blur =
		typeof blurData === "string" && blurData.startsWith("data:image/") && blurData.length <= 4000 ? blurData : null;
	return { data: { id, r2Key, width, height, blurData: blur, alt: text(alt, 500) ?? null } };
}

/** An array of distinct ids (for reorder requests). */
export function parseIdList(raw: unknown, max = 1000): string[] | null {
	const ids = isObject(raw) ? raw.ids : undefined;
	if (!Array.isArray(ids) || ids.length > max) return null;
	if (!ids.every((id) => typeof id === "string" && ID_RE.test(id))) return null;
	return new Set(ids).size === ids.length ? (ids as string[]) : null;
}

export function parseCategoryName(raw: unknown): { name?: string; error?: string } {
	const name = isObject(raw) ? text(raw.name, 80) : undefined;
	if (!name) return { error: "Name is required." };
	if (!slugify(name)) return { error: "Use at least one letter or number." };
	return { name };
}

export interface CategoryPatch {
	name?: string;
	slug?: string;
	description?: string | null;
	coverMediaId?: string | null;
}

/** PATCH body for a category: any of name, web address (slug), description and cover (null = automatic). */
export function parseCategoryPatch(raw: unknown): { data: CategoryPatch; errors: Record<string, string> } {
	const data: CategoryPatch = {};
	const errors: Record<string, string> = {};
	if (!isObject(raw)) return { data, errors: { _: "Invalid input." } };
	if (raw.name !== undefined) {
		const name = text(raw.name, 80);
		if (!name) errors.name = "Name is required.";
		else if (!slugify(name)) errors.name = "Use at least one letter or number.";
		else data.name = name;
	}
	if (raw.slug !== undefined) {
		const slug = typeof raw.slug === "string" ? slugify(raw.slug) : "";
		if (!slug) errors.slug = "Use at least one letter or number.";
		else data.slug = slug;
	}
	if (raw.description !== undefined) data.description = text(raw.description, 400) ?? null;
	if (raw.coverMediaId !== undefined) {
		if (raw.coverMediaId === null) data.coverMediaId = null;
		else if (typeof raw.coverMediaId === "string" && ID_RE.test(raw.coverMediaId)) data.coverMediaId = raw.coverMediaId;
		else errors.coverMediaId = "Unknown photo.";
	}
	return { data, errors };
}

// ---------- site settings ----------

/** Labels the site has an icon for (src/components/SocialIcon.tsx). Others show as text. */
export const SOCIAL_PRESETS = ["Instagram", "YouTube", "Facebook", "LinkedIn", "Vimeo", "Behance", "TikTok", "X"] as const;

export const SETTINGS_LIMITS = {
	socials: 10,
	services: 12,
	includes: 8,
	paragraphs: 8,
	facts: 4,
	steps: 4,
	trusted: 16,
	strip: 20,
} as const;

export type SettingsPatch = Partial<
	Pick<
		Settings,
		| "whatsapp"
		| "calendlyUrl"
		| "contactEmail"
		| "socials"
		| "services"
		| "about"
		| "cursor"
		| "heroText"
		| "trusted"
		| "googleReviewUrl"
		| "aboutPhoto"
		| "siteName"
		| "tagline"
		| "heroHeadline"
		| "strip"
		| "homeVideo"
	>
>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isHttpsUrl(s: string): boolean {
	try {
		return new URL(s).protocol === "https:";
	} catch {
		return false;
	}
}

/** Required-or-empty trimmed string; undefined when not a string. */
const plain = (v: unknown, max: number): string | undefined => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

/** Lines from an array or a newline-separated string. */
function lines(v: unknown, maxLines: number, maxLen: number): string[] {
	const list = Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : [];
	return list
		.flatMap((x) => (typeof x === "string" && x.trim() ? [x.trim().slice(0, maxLen)] : []))
		.slice(0, maxLines);
}

/**
 * The fields present in `raw` (any key of SettingsPatch), cleaned. An empty contact value hides it on the
 * site. `errors` is keyed by field path, e.g. `socials.2.url`.
 */
export function parseSettingsPatch(raw: unknown): { data: SettingsPatch; errors: Errors } {
	const data: SettingsPatch = {};
	const errors: Errors = {};
	if (!isObject(raw)) return { data, errors: { form: "Invalid request." } };

	if (raw.whatsapp !== undefined) {
		const w = isObject(raw.whatsapp) ? raw.whatsapp : {};
		const number = (plain(w.number, 40) ?? "").replace(/[\s()+.-]/g, "");
		if (number && !/^\d{8,15}$/.test(number)) errors["whatsapp.number"] = "Use the full number with country code, digits only (e.g. 919876543210).";
		data.whatsapp = { number, message: plain(w.message, 500) ?? "" };
	}

	if (raw.calendlyUrl !== undefined) {
		const url = plain(raw.calendlyUrl, 500) ?? "";
		let host = "";
		try {
			host = new URL(url).hostname;
		} catch {}
		if (url && (!isHttpsUrl(url) || !(host === "calendly.com" || host.endsWith(".calendly.com"))))
			errors.calendlyUrl = "Paste your Calendly link, e.g. https://calendly.com/your-name/intro-call.";
		data.calendlyUrl = url;
	}

	if (raw.contactEmail !== undefined) {
		const email = plain(raw.contactEmail, 200) ?? "";
		if (email && !EMAIL_RE.test(email)) errors.contactEmail = "That email address doesn't look right.";
		data.contactEmail = email;
	}

	if (raw.socials !== undefined) {
		if (!Array.isArray(raw.socials)) errors.socials = "Invalid list.";
		else if (raw.socials.length > SETTINGS_LIMITS.socials) errors.socials = `At most ${SETTINGS_LIMITS.socials} links.`;
		else {
			data.socials = raw.socials.map((e, i) => {
				const o = isObject(e) ? e : {};
				const label = plain(o.label, 40) ?? "";
				const url = plain(o.url, 500) ?? "";
				if (!label) errors[`socials.${i}.label`] = "Pick or type a name.";
				if (!isHttpsUrl(url)) errors[`socials.${i}.url`] = "Use a full link starting with https://";
				return { label, url };
			});
		}
	}

	if (raw.services !== undefined) {
		if (!Array.isArray(raw.services)) errors.services = "Invalid list.";
		else if (raw.services.length > SETTINGS_LIMITS.services) errors.services = `At most ${SETTINGS_LIMITS.services} services.`;
		else {
			const ids = new Set<string>();
			data.services = raw.services.map((e, i) => {
				const o = isObject(e) ? e : {};
				const name = plain(o.name, 60) ?? "";
				if (!name) errors[`services.${i}.name`] = "Give the service a name.";
				// Keep a valid existing id (so shared /services#links keep working); else make one from the name.
				const base = slugify(name) || `service-${i + 1}`;
				let id = typeof o.id === "string" && SLUG_RE.test(o.id) && !ids.has(o.id) ? o.id : base;
				for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
				ids.add(id);
				const categorySlug = typeof o.categorySlug === "string" && SLUG_RE.test(o.categorySlug) ? o.categorySlug : null;
				const mediaId = typeof o.mediaId === "string" && ID_RE.test(o.mediaId) ? o.mediaId : null;
				// Every service needs its own photo: /services shows it in the panel and the hero's prints.
				if (!mediaId) errors[`services.${i}.mediaId`] = "Choose a photo for this service.";
				return {
					id,
					name,
					summary: plain(o.summary, 400) ?? "",
					includes: lines(o.includes, SETTINGS_LIMITS.includes, 120),
					categorySlug,
					mediaId,
					price: plain(o.price, 60) || null,
					hidden: o.hidden === true,
				};
			});
		}
	}

	if (raw.about !== undefined) {
		const a = isObject(raw.about) ? raw.about : {};
		const heading = plain(a.heading, 120) ?? "";
		if (!heading) errors["about.heading"] = "Add a heading.";
		const body = lines(a.body, SETTINGS_LIMITS.paragraphs, 2000);
		const pairList = <K extends string>(v: unknown, max: number, k1: K, k2: K, len1: number, len2: number) =>
			(Array.isArray(v) ? v : []).slice(0, max).flatMap((e) => {
				const o = isObject(e) ? e : {};
				const x = plain(o[k1], len1) ?? "";
				const y = plain(o[k2], len2) ?? "";
				return x && y ? [{ [k1]: x, [k2]: y } as Record<K, string>] : [];
			});
		data.about = {
			heading,
			body,
			facts: pairList(a.facts, SETTINGS_LIMITS.facts, "value", "label", 20, 60),
			steps: pairList(a.steps, SETTINGS_LIMITS.steps, "title", "text", 60, 400),
		};
	}

	if (raw.googleReviewUrl !== undefined) {
		const url = plain(raw.googleReviewUrl, 500) ?? "";
		if (url && !isHttpsUrl(url)) errors.googleReviewUrl = "Use a full link starting with https://";
		data.googleReviewUrl = url;
	}

	if (raw.trusted !== undefined) {
		// Malformed input is an error, never "empty": saving an empty list deletes every logo.
		const t = isObject(raw.trusted) ? raw.trusted : null;
		const items = t && Array.isArray(t.items) ? t.items : null;
		if (!t || !items) errors.trusted = "Trusted by didn't come through properly. Please reload and try again.";
		else if (items.length > SETTINGS_LIMITS.trusted) errors.trusted = `At most ${SETTINGS_LIMITS.trusted} names.`;
		else {
			const ids = new Set<string>();
			data.trusted = {
				heading: plain(t.heading, 60) || "Trusted by",
				items: items.map((e, i) => {
					const o = isObject(e) ? e : {};
					const name = plain(o.name, 60) ?? "";
					if (!name) errors[`trusted.${i}.name`] = "Add the brand or venue name.";
					const url = plain(o.url, 500) ?? "";
					if (url && !isHttpsUrl(url)) errors[`trusted.${i}.url`] = "Use a full link starting with https://";
					let id = typeof o.id === "string" && ID_RE.test(o.id) && !ids.has(o.id) ? o.id : `t-${i + 1}`;
					for (let n = 2; ids.has(id); n++) id = `t-${i + 1}-${n}`;
					ids.add(id);
					const l = isObject(o.logo) ? o.logo : null;
					const logo =
						l && typeof l.r2Key === "string" && SITE_ASSET_KEY_RE.test(l.r2Key) && Number(l.width) > 0 && Number(l.height) > 0
							? { r2Key: l.r2Key, width: Math.round(Number(l.width)), height: Math.round(Number(l.height)) }
							: null;
					// A logo that doesn't parse would be deleted on save: refuse instead.
					if (o.logo != null && !logo) errors[`trusted.${i}.logo`] = "That logo didn't come through properly.";
					return { id, name, url: url || null, logo };
				}),
			};
		}
	}

	if (raw.aboutPhoto !== undefined) {
		if (raw.aboutPhoto === null) data.aboutPhoto = null;
		else {
			const photo = parseAboutPhoto(raw.aboutPhoto);
			if (photo) data.aboutPhoto = photo;
			else errors.aboutPhoto = "That photo can't be used.";
		}
	}

	if (raw.cursor !== undefined) {
		if ((CURSOR_STYLES as readonly unknown[]).includes(raw.cursor)) data.cursor = raw.cursor as CursorStyle;
		else errors.cursor = "Pick one of the cursor styles.";
	}

	if (raw.heroText !== undefined) {
		if (isHeroTextSize(raw.heroText)) data.heroText = raw.heroText;
		else errors.heroText = "Pick small, medium or large.";
	}

	if (raw.siteName !== undefined) {
		const name = plain(raw.siteName, 40) ?? "";
		if (!name) errors.siteName = "Add the name shown in the header.";
		data.siteName = name;
	}

	if (raw.tagline !== undefined) data.tagline = plain(raw.tagline, 60) ?? "";

	if (raw.heroHeadline !== undefined) {
		const list = Array.isArray(raw.heroHeadline) ? raw.heroHeadline : [];
		if (list.length > HERO_HEADLINE_LINES) errors.heroHeadline = `At most ${HERO_HEADLINE_LINES} lines.`;
		const headline = lines(list, HERO_HEADLINE_LINES, 40);
		if (headline.length === 0) errors.heroHeadline = "Write at least one line for the headline.";
		data.heroHeadline = headline;
	}

	if (raw.homeVideo !== undefined) {
		if (raw.homeVideo === null) data.homeVideo = null;
		else {
			// Never read a malformed value as "none": saving null queues the video for deletion.
			const video = parseHomeVideo(raw.homeVideo);
			const seconds = video?.video.duration ?? 0;
			if (!video) errors.homeVideo = "The video didn't come through properly. Please reload and try again.";
			else if (seconds < HOME_VIDEO_LIMITS.minSeconds - 0.5 || seconds > HOME_VIDEO_LIMITS.maxSeconds + 0.5)
				errors.homeVideo = `The video must be ${HOME_VIDEO_LIMITS.minSeconds} to ${HOME_VIDEO_LIMITS.maxSeconds} seconds long.`;
			else data.homeVideo = video;
		}
	}

	if (raw.strip !== undefined) {
		if (raw.strip === null) data.strip = null;
		else if (!Array.isArray(raw.strip)) errors.strip = "Invalid list.";
		else if (raw.strip.length > SETTINGS_LIMITS.strip) errors.strip = `At most ${SETTINGS_LIMITS.strip} words.`;
		else {
			data.strip = raw.strip.map((e, i) => {
				const o = isObject(e) ? e : {};
				const text = plain(o.text, 40) ?? "";
				if (!text) errors[`strip.${i}.text`] = "Type a word or short phrase.";
				const serviceId = typeof o.serviceId === "string" && SLUG_RE.test(o.serviceId) ? o.serviceId : null;
				return { text, serviceId };
			});
		}
	}

	return { data, errors };
}
