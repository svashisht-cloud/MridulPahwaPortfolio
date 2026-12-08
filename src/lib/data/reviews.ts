/**
 * Reviews and review links: the public reads (approved reviews only, never an
 * email), the form's insert, and the admin's reads and writes. Statements that
 * pages need are exported as builders so they join existing batches.
 */
import type { ReviewInput, ReviewPatch } from "../reviews";
import { REVIEW_LIMITS, newReviewCode } from "../reviews";
import type { AdminReview, ImageMedia, Review, ReviewLink, ReviewStatus } from "../types";
import { ValidationError } from "./admin";
import { rowToMedia } from "./mappers";
import type { Db, Stmt } from "./queries";

/** Public review columns, with the project (only if published) and its cover. Only approved reviews the customer agreed to show. */
const PUBLIC_SELECT = `
SELECT r.id, r.name, r.event, r.city, r.rating, r.body, r.created_at,
       p.id AS p_id, p.slug AS p_slug, p.title AS p_title,
       m.id AS cv_id, m.r2_key AS cv_r2_key, m.width AS cv_width, m.height AS cv_height,
       m.blur_data AS cv_blur_data, m.alt AS cv_alt
FROM reviews r
LEFT JOIN projects p ON p.id = r.project_id AND p.status = 'published'
LEFT JOIN media m ON m.id = COALESCE(
	(SELECT id FROM media WHERE id = p.cover_media_id AND project_id = p.id AND kind = 'image'),
	(SELECT id FROM media WHERE project_id = p.id AND kind = 'image' ORDER BY sort_order, id LIMIT 1)
)
WHERE r.status = 'approved' AND r.consent = 1`;

interface PublicRow {
	id: string;
	name: string;
	event: string | null;
	city: string | null;
	rating: number | null;
	body: string;
	created_at: string;
	p_id: string | null;
	p_slug: string | null;
	p_title: string | null;
	cv_id: string | null;
	cv_r2_key: string | null;
	cv_width: number | null;
	cv_height: number | null;
	cv_blur_data: string | null;
	cv_alt: string | null;
}

type CoverCols = Pick<PublicRow, "cv_id" | "cv_r2_key" | "cv_width" | "cv_height" | "cv_blur_data" | "cv_alt">;

/** The project cover from the `cv_*` columns, or null. */
function coverFromRow(r: CoverCols, projectId: string | null): ImageMedia | null {
	if (!r.cv_id || !projectId) return null;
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
		layout: "auto",
		sort_order: 0,
		created_at: "",
	});
	return m?.kind === "image" ? m : null;
}

function rowToReview(r: PublicRow): Review {
	const cover = coverFromRow(r, r.p_id);
	return {
		id: r.id,
		name: r.name,
		event: r.event,
		city: r.city,
		rating: r.rating,
		body: r.body,
		project: r.p_slug && r.p_title ? { slug: r.p_slug, title: r.p_title, cover } : null,
		createdAt: r.created_at,
	};
}

export const rowsToReviews = (rows: unknown[]) => (rows as PublicRow[]).map(rowToReview);

/** How many reviews the home page cycles through. */
export const HOME_REVIEWS_MAX = 8;

/** Home: approved reviews marked "show on home", in the admin's order. */
export function homeReviewsStatement(db: Db): Stmt {
	return db.prepare(`${PUBLIC_SELECT} AND r.featured = 1 ORDER BY r.sort_order, r.created_at DESC LIMIT ${HOME_REVIEWS_MAX}`);
}

/** A project page: its approved reviews, featured first. */
export function projectReviewsStatement(db: Db, slug: string): Stmt {
	return db.prepare(`${PUBLIC_SELECT} AND p.slug = ?1 ORDER BY r.featured DESC, r.sort_order, r.created_at DESC`).bind(slug);
}

/** /reviews: every approved review, featured first, then newest. One round trip. */
export async function queryReviews(db: Db): Promise<Review[]> {
	const { results } = await db.prepare(`${PUBLIC_SELECT} ORDER BY r.featured DESC, r.sort_order, r.created_at DESC`).all<PublicRow>();
	return results.map(rowToReview);
}

export interface ReviewLinkPage {
	id: string;
	code: string;
	projectId: string | null;
	label: string | null;
	project: { title: string; cover: ImageMedia | null } | null;
}

type LinkPageRow = { id: string; code: string; project_id: string | null; label: string | null; p_title: string | null } & CoverCols;

/** An active review link, with its project's title and cover (any status: Mridul sends links before publishing). */
export function reviewLinkStatement(db: Db, code: string): Stmt {
	return db
		.prepare(
			`SELECT l.id, l.code, l.project_id, l.label, p.title AS p_title,
			        m.id AS cv_id, m.r2_key AS cv_r2_key, m.width AS cv_width, m.height AS cv_height, m.blur_data AS cv_blur_data, m.alt AS cv_alt
			 FROM review_links l
			 LEFT JOIN projects p ON p.id = l.project_id
			 LEFT JOIN media m ON m.id = COALESCE(
			   (SELECT id FROM media WHERE id = p.cover_media_id AND project_id = p.id AND kind = 'image'),
			   (SELECT id FROM media WHERE project_id = p.id AND kind = 'image' ORDER BY sort_order, id LIMIT 1))
			 WHERE l.code = ?1 AND l.active = 1`,
		)
		.bind(code);
}

export function rowToReviewLinkPage(row: LinkPageRow | undefined): ReviewLinkPage | null {
	if (!row) return null;
	return {
		id: row.id,
		code: row.code,
		projectId: row.project_id,
		label: row.label,
		project: row.p_title ? { title: row.p_title, cover: coverFromRow(row, row.project_id) } : null,
	};
}

export async function queryReviewLink(db: Db, code: string): Promise<ReviewLinkPage | null> {
	return rowToReviewLinkPage((await reviewLinkStatement(db, code).first<LinkPageRow>()) ?? undefined);
}

/** Active review link codes, so their pages can be prerendered. */
export async function queryReviewLinkCodes(db: Db): Promise<string[]> {
	const { results } = await db.prepare(`SELECT code FROM review_links WHERE active = 1`).all<{ code: string }>();
	return results.map((r) => r.code);
}

export class TooManyReviewsError extends Error {}

/** The review came through a link that has since been switched off or deleted. */
export class ExpiredLinkError extends Error {}

/**
 * Stores a review from the form as "new", attached to its link's project.
 * One statement, so the "too many waiting" cap and the link check hold even
 * when reviews arrive at the same moment. Refuses (and stores nothing) when
 * too many are waiting or when its link is no longer active.
 */
export async function insertFormReview(db: Db, d: ReviewInput, now = new Date().toISOString()): Promise<string> {
	const id = crypto.randomUUID();
	const { results } = await db
		.prepare(
			`INSERT INTO reviews (id, name, email, event, city, rating, body, project_id, status, featured, sort_order, consent, source, link_id, created_at, updated_at)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, l.project_id, 'new', 0, 0, ?8, 'form', l.id, ?9, ?9
			 FROM (SELECT 1) LEFT JOIN review_links l ON l.code = ?10 AND l.active = 1
			 WHERE (SELECT COUNT(*) FROM reviews WHERE status = 'new') < ?11 AND (?10 IS NULL OR l.id IS NOT NULL)
			 RETURNING id`,
		)
		.bind(id, d.name, d.email, d.event, d.city, d.rating, d.body, d.consent ? 1 : 0, now, d.code ?? null, REVIEW_LIMITS.maxNew)
		.all();
	if (results.length > 0) return id;
	// Nothing stored: say why (rare, so the extra read is fine).
	const waiting = await db.prepare(`SELECT COUNT(*) AS n FROM reviews WHERE status = 'new'`).first<{ n: number }>();
	if ((waiting?.n ?? 0) >= REVIEW_LIMITS.maxNew) throw new TooManyReviewsError();
	throw new ExpiredLinkError();
}

// ---------- admin ----------

interface AdminRow {
	id: string;
	name: string;
	email: string | null;
	event: string | null;
	city: string | null;
	rating: number | null;
	body: string;
	project_id: string | null;
	p_title: string | null;
	status: string;
	featured: number;
	sort_order: number;
	consent: number;
	source: string;
	link_id: string | null;
	created_at: string;
	updated_at: string;
}

function rowToAdminReview(r: AdminRow): AdminReview {
	return {
		id: r.id,
		name: r.name,
		email: r.email,
		event: r.event,
		city: r.city,
		rating: r.rating,
		body: r.body,
		createdAt: r.created_at,
		updatedAt: r.updated_at,
		status: (["new", "approved", "hidden"].includes(r.status) ? r.status : "new") as ReviewStatus,
		featured: r.featured === 1,
		sortOrder: r.sort_order,
		consent: r.consent === 1,
		source: r.source === "admin" ? "admin" : "form",
		projectId: r.project_id,
		projectTitle: r.p_title,
		linkId: r.link_id,
	};
}

const ADMIN_SELECT = `SELECT r.*, p.title AS p_title FROM reviews r LEFT JOIN projects p ON p.id = r.project_id`;

/** Every review, newest first (the admin filters by status in the browser). */
export async function adminListReviews(db: Db): Promise<AdminReview[]> {
	const { results } = await db.prepare(`${ADMIN_SELECT} ORDER BY r.created_at DESC, r.id`).all<AdminRow>();
	return results.map(rowToAdminReview);
}

export async function adminGetReview(db: Db, id: string): Promise<AdminReview | null> {
	const row = await db.prepare(`${ADMIN_SELECT} WHERE r.id = ?1`).bind(id).first<AdminRow>();
	return row ? rowToAdminReview(row) : null;
}

async function assertProject(db: Db, projectId: string | null | undefined) {
	if (!projectId) return;
	const row = await db.prepare(`SELECT id FROM projects WHERE id = ?1`).bind(projectId).first();
	if (!row) throw new ValidationError({ projectId: "That project no longer exists." });
}

/** A review typed in by the admin (from WhatsApp, Google…): approved straight away. */
export async function adminCreateReview(db: Db, p: ReviewPatch, now = new Date().toISOString()): Promise<string> {
	await assertProject(db, p.projectId);
	const id = crypto.randomUUID();
	await db
		.prepare(
			`INSERT INTO reviews (id, name, email, event, city, rating, body, project_id, status, featured, sort_order, consent, source, created_at, updated_at)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
			         (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM reviews), ?11, 'admin', ?12, ?12)`,
		)
		.bind(
			id,
			p.name ?? "",
			p.email ?? null,
			p.event ?? null,
			p.city ?? null,
			p.rating ?? null,
			p.body ?? "",
			p.projectId ?? null,
			p.status ?? "approved",
			p.featured ? 1 : 0,
			p.consent === false ? 0 : 1,
			now,
		)
		.all();
	return id;
}

const PATCH_COLUMNS: Record<keyof ReviewPatch, string> = {
	name: "name",
	email: "email",
	event: "event",
	city: "city",
	rating: "rating",
	body: "body",
	projectId: "project_id",
	status: "status",
	featured: "featured",
	consent: "consent",
};

/** Applies the fields given. A review shown on home goes to the end of the home order. */
export async function adminUpdateReview(db: Db, id: string, p: ReviewPatch, now = new Date().toISOString()): Promise<boolean> {
	await assertProject(db, p.projectId);
	const sets: string[] = [];
	const values: unknown[] = [];
	for (const [k, col] of Object.entries(PATCH_COLUMNS) as [keyof ReviewPatch, string][]) {
		if (p[k] === undefined) continue;
		const v = p[k];
		values.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
		sets.push(`${col} = ?${values.length}`);
	}
	// Only a review newly put on home goes to the end; re-saving one already there keeps its place.
	if (p.featured === true) sets.push(`sort_order = CASE WHEN featured = 1 THEN sort_order ELSE (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM reviews) END`);
	values.push(now);
	sets.push(`updated_at = ?${values.length}`);
	values.push(id);
	const { results } = await db
		.prepare(`UPDATE reviews SET ${sets.join(", ")} WHERE id = ?${values.length} RETURNING id`)
		.bind(...values)
		.all();
	return results.length > 0;
}

export async function adminDeleteReview(db: Db, id: string): Promise<boolean> {
	const { results } = await db.prepare(`DELETE FROM reviews WHERE id = ?1 RETURNING id`).bind(id).all();
	return results.length > 0;
}

/** The home order of the featured reviews (ids in order). */
export async function adminReorderReviews(db: Db, ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await db.batch(ids.map((id, i) => db.prepare(`UPDATE reviews SET sort_order = ?1 WHERE id = ?2`).bind(i + 1, id)));
}

/** The published project slug a review shows on, if any (for re-rendering its page). */
export async function reviewProjectSlug(db: Db, projectId: string | null): Promise<string | null> {
	if (!projectId) return null;
	const row = await db.prepare(`SELECT slug FROM projects WHERE id = ?1 AND status = 'published'`).bind(projectId).first<{ slug: string }>();
	return row?.slug ?? null;
}

// ---------- review links ----------

interface LinkRow {
	id: string;
	code: string;
	project_id: string | null;
	p_title: string | null;
	label: string | null;
	active: number;
	created_at: string;
	n: number;
}

const rowToLink = (r: LinkRow): ReviewLink => ({
	id: r.id,
	code: r.code,
	projectId: r.project_id,
	projectTitle: r.p_title,
	label: r.label,
	active: r.active === 1,
	createdAt: r.created_at,
	reviewCount: r.n,
});

const LINK_SELECT = `SELECT l.*, p.title AS p_title, (SELECT COUNT(*) FROM reviews r WHERE r.link_id = l.id) AS n
FROM review_links l LEFT JOIN projects p ON p.id = l.project_id`;

export async function adminListReviewLinks(db: Db): Promise<ReviewLink[]> {
	const { results } = await db.prepare(`${LINK_SELECT} ORDER BY l.created_at DESC, l.id`).all<LinkRow>();
	return results.map(rowToLink);
}

export async function adminCreateReviewLink(
	db: Db,
	{ projectId, label }: { projectId: string | null; label: string | null },
	now = new Date().toISOString(),
): Promise<ReviewLink> {
	await assertProject(db, projectId);
	const id = crypto.randomUUID();
	await db
		.prepare(`INSERT INTO review_links (id, code, project_id, label, active, created_at) VALUES (?1, ?2, ?3, ?4, 1, ?5)`)
		.bind(id, newReviewCode(), projectId, label, now)
		.all();
	const row = await db.prepare(`${LINK_SELECT} WHERE l.id = ?1`).bind(id).first<LinkRow>();
	return rowToLink(row!);
}

/** Switches a link on or off. Returns its code (for re-rendering its page), or null if missing. */
export async function adminSetReviewLinkActive(db: Db, id: string, active: boolean): Promise<string | null> {
	const row = await db
		.prepare(`UPDATE review_links SET active = ?1 WHERE id = ?2 RETURNING code`)
		.bind(active ? 1 : 0, id)
		.first<{ code: string }>();
	return row?.code ?? null;
}

/** Deletes a link (its reviews stay, unlinked). Returns its code, or null if missing. */
export async function adminDeleteReviewLink(db: Db, id: string): Promise<string | null> {
	const row = await db.prepare(`DELETE FROM review_links WHERE id = ?1 RETURNING code`).bind(id).first<{ code: string }>();
	return row?.code ?? null;
}
