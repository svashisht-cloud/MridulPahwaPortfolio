/**
 * Reviews: what a customer may send through the review form, and what the
 * admin may change. Shared by the browser form, the Worker route and the admin,
 * so the rules are the same everywhere. Pure: no I/O.
 */
import type { ReviewStatus } from "./types";

export const REVIEW_LIMITS = {
	name: 80,
	event: 60,
	city: 60,
	email: 200,
	bodyMin: 20,
	bodyMax: 1500,
	label: 80,
	/** Unapproved reviews kept at most; past this the form says "try later" (bounds what a flood can write). */
	maxNew: 300,
	/** A form sent faster than this after it loaded is treated as a bot. */
	minFillMs: 4000,
} as const;

/** Suggestions for the event field (free text is fine too). */
export const EVENT_TYPES = ["Wedding", "Pre-wedding", "Engagement", "Event", "Portrait session", "Brand / commercial"] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^[a-z0-9]{6,24}$/;

type Errors = Record<string, string>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Trimmed, single-spaced text, cut to `max`; "" when missing. */
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Trimmed text that keeps line breaks (paragraphs), at most two in a row. */
const para = (v: unknown, max: number) =>
	typeof v === "string"
		? v
				.replace(/\r\n?/g, "\n")
				.replace(/[^\S\n]+/g, " ")
				.replace(/\n{3,}/g, "\n\n")
				.trim()
				.slice(0, max)
		: "";

export function isReviewCode(v: unknown): v is string {
	return typeof v === "string" && CODE_RE.test(v);
}

export interface ReviewInput {
	name: string;
	email: string | null;
	event: string | null;
	city: string | null;
	rating: number | null;
	body: string;
	consent: boolean;
	/** The /review/<code> link it came through, if any. */
	code: string | null;
	/** Honeypot: humans never fill it. */
	website: string;
	/** When the form loaded (ms since epoch), for the fill-time check. */
	startedAt: number | null;
}

/** A review sent through the public form. */
export function parseReview(raw: unknown): { data: ReviewInput; errors: Errors } {
	const o = isObject(raw) ? raw : {};
	const errors: Errors = {};
	const name = text(o.name, REVIEW_LIMITS.name);
	if (!name) errors.name = "Please add your name.";
	const email = text(o.email, REVIEW_LIMITS.email);
	if (email && !EMAIL_RE.test(email)) errors.email = "That email doesn't look right (or leave it empty).";
	const body = para(o.body, REVIEW_LIMITS.bodyMax + 1);
	if (body.length < REVIEW_LIMITS.bodyMin) errors.body = `A few more words, please (at least ${REVIEW_LIMITS.bodyMin} characters).`;
	else if (body.length > REVIEW_LIMITS.bodyMax) errors.body = `Please keep it under ${REVIEW_LIMITS.bodyMax} characters.`;
	const r = Number(o.rating);
	const rating = Number.isInteger(r) && r >= 1 && r <= 5 ? r : null;
	if (o.rating !== undefined && o.rating !== null && o.rating !== "" && rating === null) errors.rating = "Pick 1 to 5 stars.";
	const started = Number(o.startedAt);
	return {
		data: {
			name,
			email: email || null,
			event: text(o.event, REVIEW_LIMITS.event) || null,
			city: text(o.city, REVIEW_LIMITS.city) || null,
			rating,
			body: body.slice(0, REVIEW_LIMITS.bodyMax),
			consent: o.consent === true,
			code: isReviewCode(o.code) ? o.code : null,
			website: text(o.website, 200),
			startedAt: Number.isFinite(started) && started > 0 ? started : null,
		},
		errors,
	};
}

/** True when the form looks machine-sent: honeypot filled, or sent too fast. */
export function looksLikeBot(d: ReviewInput, now = Date.now()): boolean {
	if (d.website) return true;
	return d.startedAt !== null && now - d.startedAt < REVIEW_LIMITS.minFillMs;
}

export interface ReviewPatch {
	name?: string;
	email?: string | null;
	event?: string | null;
	city?: string | null;
	rating?: number | null;
	body?: string;
	projectId?: string | null;
	status?: ReviewStatus;
	featured?: boolean;
	consent?: boolean;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const STATUSES: readonly ReviewStatus[] = ["new", "approved", "hidden"];

/**
 * Admin changes to a review: only the fields present, cleaned. With
 * `create`, name and text are required (a review typed in by the admin).
 */
export function parseReviewPatch(raw: unknown, { create = false } = {}): { data: ReviewPatch; errors: Errors } {
	const o = isObject(raw) ? raw : {};
	const data: ReviewPatch = {};
	const errors: Errors = {};
	if (create || o.name !== undefined) {
		data.name = text(o.name, REVIEW_LIMITS.name);
		if (!data.name) errors.name = "Add the customer's name.";
	}
	if (create || o.body !== undefined) {
		data.body = para(o.body, REVIEW_LIMITS.bodyMax);
		if (!data.body) errors.body = "Add the review text.";
	}
	if (o.email !== undefined) {
		const e = text(o.email, REVIEW_LIMITS.email);
		if (e && !EMAIL_RE.test(e)) errors.email = "That email doesn't look right.";
		data.email = e || null;
	}
	if (o.event !== undefined) data.event = text(o.event, REVIEW_LIMITS.event) || null;
	if (o.city !== undefined) data.city = text(o.city, REVIEW_LIMITS.city) || null;
	if (o.rating !== undefined) {
		const r = Number(o.rating);
		if (o.rating === null || o.rating === "") data.rating = null;
		else if (Number.isInteger(r) && r >= 1 && r <= 5) data.rating = r;
		else errors.rating = "Pick 1 to 5 stars.";
	}
	if (o.projectId !== undefined) {
		if (o.projectId === null || o.projectId === "") data.projectId = null;
		else if (typeof o.projectId === "string" && ID_RE.test(o.projectId)) data.projectId = o.projectId;
		else errors.projectId = "Pick a project.";
	}
	if (o.status !== undefined) {
		if (STATUSES.includes(o.status as ReviewStatus)) data.status = o.status as ReviewStatus;
		else errors.status = "Unknown status.";
	}
	if (o.featured !== undefined) data.featured = o.featured === true;
	if (o.consent !== undefined) data.consent = o.consent === true;
	return { data, errors };
}

/** A review link the admin creates: an optional project and label. */
export function parseReviewLink(raw: unknown): { data: { projectId: string | null; label: string | null }; errors: Errors } {
	const o = isObject(raw) ? raw : {};
	const errors: Errors = {};
	let projectId: string | null = null;
	if (typeof o.projectId === "string" && o.projectId) {
		if (ID_RE.test(o.projectId)) projectId = o.projectId;
		else errors.projectId = "Pick a project.";
	}
	return { data: { projectId, label: text(o.label, REVIEW_LIMITS.label) || null }, errors };
}

/** A random link code: 10 lowercase letters and digits (no look-alikes). */
export function newReviewCode(): string {
	const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
	const bytes = crypto.getRandomValues(new Uint8Array(10));
	return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

/** The WhatsApp text that goes with a review link. */
export function reviewInviteText(link: string, name?: string | null): string {
	const hi = name ? `Hi ${name}! ` : "Hi! ";
	return `${hi}Thank you for having me. If you have a minute, I'd love to hear how it went. It means a lot and helps others find me: ${link}`;
}
