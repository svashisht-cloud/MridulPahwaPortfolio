/**
 * Admin input -> clean values. Pure and shared by the admin UI (to show errors
 * early) and the API (the real check). Unknown fields are ignored.
 */
import type { Credit, MediaLayout, ProjectStatus } from "../types";

export type Errors = Record<string, string>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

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
	return { data, errors };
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
