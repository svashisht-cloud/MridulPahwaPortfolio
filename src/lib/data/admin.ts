/**
 * Admin reads and writes. Unlike queries.ts these see drafts too. Each function
 * takes the database, so tests run the same SQL on SQLite. Multi-statement
 * writes go through one `db.batch()` (a transaction on D1).
 */
import type { Category, ImageMedia, Media, Project, ProjectWithMedia, Settings, YouTubeMedia } from "../types";
import type { CategoryPatch, MediaPatch, NewImage, NewVideo, ProjectPatch, SettingsPatch } from "../admin/validate";
import { slugify } from "../admin/validate";
import {
	parseSettings,
	rowToCategory,
	rowToMedia,
	rowToProject,
	rowsToMedia,
	type CategoryRow,
	type MediaRow,
	type ProjectRow,
	type SettingRow,
} from "./mappers";
import { settingsToRows } from "./seed-sql";
import { queuePreviousSitePhotos } from "../media/cleanup";
import type { Db } from "./queries";
import { pickRelated } from "./related";

const NOW = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";

export interface AdminProjectSummary {
	id: string;
	slug: string;
	title: string;
	status: Project["status"];
	featured: boolean;
	categoryName: string | null;
	cover: ImageMedia | null;
	mediaCount: number;
	updatedAt: string;
}

type SummaryRow = ProjectRow & { media_count: number; cv_id: string | null };

/** Every project, drafts included, in site order, with its cover. One round trip. */
export async function adminListProjects(db: Db): Promise<AdminProjectSummary[]> {
	const [projectRes, coverRes] = await db.batch([
		db.prepare(
			`SELECT p.*, c.slug AS cat_slug, c.name AS cat_name,
			        (SELECT COUNT(*) FROM media WHERE project_id = p.id) AS media_count,
			        COALESCE(
			          (SELECT id FROM media WHERE id = p.cover_media_id AND project_id = p.id AND kind = 'image'),
			          (SELECT id FROM media WHERE project_id = p.id AND kind = 'image' ORDER BY sort_order, id LIMIT 1)
			        ) AS cv_id
			 FROM projects p LEFT JOIN categories c ON c.id = p.category_id
			 ORDER BY p.sort_order, p.id`,
		),
		db.prepare(
			`SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id
			 WHERE m.kind = 'image' AND m.id = COALESCE(
			   (SELECT id FROM media WHERE id = p.cover_media_id AND project_id = p.id AND kind = 'image'),
			   (SELECT id FROM media WHERE project_id = p.id AND kind = 'image' ORDER BY sort_order, id LIMIT 1))`,
		),
	]);
	const covers = new Map<string, ImageMedia>();
	for (const r of coverRes.results as MediaRow[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") covers.set(m.id, m);
	}
	return (projectRes.results as SummaryRow[]).map((r) => {
		const p = rowToProject(r);
		return {
			id: p.id,
			slug: p.slug,
			title: p.title,
			status: p.status,
			featured: p.featured,
			categoryName: p.category?.name ?? null,
			cover: (r.cv_id && covers.get(r.cv_id)) || null,
			mediaCount: r.media_count,
			updatedAt: p.updatedAt,
		};
	});
}

/** One project (any status) with all its media. One round trip. */
export async function adminGetProject(db: Db, id: string): Promise<ProjectWithMedia | null> {
	const [projectRes, mediaRes] = await db.batch([
		db.prepare(`SELECT p.*, c.slug AS cat_slug, c.name AS cat_name FROM projects p
		            LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?1`).bind(id),
		db.prepare(`SELECT * FROM media WHERE project_id = ?1 ORDER BY sort_order, id`).bind(id),
	]);
	const row = (projectRes.results as ProjectRow[])[0];
	if (!row) return null;
	return { ...rowToProject(row), media: rowsToMedia(mediaRes.results as MediaRow[]) };
}

export async function adminProjectExists(db: Db, id: string): Promise<boolean> {
	return (await db.prepare(`SELECT 1 AS x FROM projects WHERE id = ?1`).bind(id).first()) !== null;
}

export async function adminListCategories(db: Db): Promise<Category[]> {
	const { results } = await db.prepare(`SELECT * FROM categories ORDER BY sort_order, id`).all<CategoryRow>();
	return results.map(rowToCategory);
}

export class ConflictError extends Error {}

export class ValidationError extends Error {
	constructor(public errors: Record<string, string>) {
		super("Invalid input");
	}
}

/** D1 and SQLite both say "UNIQUE constraint failed: <table>.<column>". */
function rethrowUnique(err: unknown, message: string): never {
	if (err instanceof Error && /UNIQUE constraint failed/i.test(err.message)) throw new ConflictError(message);
	throw err;
}

/** First free slug: `base`, `base-2`, `base-3`... */
async function freeSlug(db: Db, table: "projects" | "categories", base: string): Promise<string> {
	const { results } = await db
		.prepare(`SELECT slug FROM ${table} WHERE slug = ?1 OR slug LIKE ?2`)
		.bind(base, `${base}-%`)
		.all<{ slug: string }>();
	const taken = new Set(results.map((r) => r.slug));
	if (!taken.has(base)) return base;
	for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** A new draft at the top of the list. */
export async function adminCreateProject(db: Db, { id, title }: { id: string; title: string }): Promise<string> {
	const slug = await freeSlug(db, "projects", slugify(title) || "project");
	try {
		await db
			.prepare(
				`INSERT INTO projects (id, slug, title, status, sort_order)
				 VALUES (?1, ?2, ?3, 'draft', (SELECT COALESCE(MIN(sort_order), 1) - 1 FROM projects))`,
			)
			.bind(id, slug, title)
			.all();
	} catch (err) {
		rethrowUnique(err, "That address is already used by another project.");
	}
	return slug;
}

const PROJECT_COLUMNS: Record<keyof Omit<ProjectPatch, "featured" | "credits">, string> = {
	title: "title",
	slug: "slug",
	description: "description",
	categoryId: "category_id",
	client: "client",
	shootDate: "shoot_date",
	status: "status",
	coverMediaId: "cover_media_id",
};

/** Applies the fields present. Returns false if the project doesn't exist. */
export async function adminUpdateProject(db: Db, id: string, patch: ProjectPatch): Promise<boolean> {
	const sets: string[] = [];
	const values: unknown[] = [id];
	const add = (column: string, value: unknown) => {
		values.push(value);
		sets.push(`${column} = ?${values.length}`);
	};
	for (const [field, column] of Object.entries(PROJECT_COLUMNS) as [keyof typeof PROJECT_COLUMNS, string][]) {
		if (patch[field] !== undefined) add(column, patch[field]);
	}
	if (patch.credits !== undefined) add("credits", JSON.stringify(patch.credits));
	if (patch.featured !== undefined) {
		add("featured", patch.featured ? 1 : 0);
		// Newly featured projects join the end of the home slides; unfeatured ones leave.
		sets.push(
			patch.featured
				? `home_order = CASE WHEN featured = 1 THEN home_order ELSE (SELECT COALESCE(MAX(home_order), -1) + 1 FROM projects) END`
				: `home_order = NULL`,
		);
	}
	sets.push(`updated_at = ${NOW}`);

	// The category must exist and the cover must be one of this project's photos.
	if ((patch.categoryId ?? patch.coverMediaId ?? null) !== null) {
		const check = await db
			.prepare(
				`SELECT (?1 IS NULL OR EXISTS (SELECT 1 FROM categories WHERE id = ?1)) AS category_ok,
				        (?2 IS NULL OR EXISTS (SELECT 1 FROM media WHERE id = ?2 AND project_id = ?3 AND kind = 'image')) AS cover_ok`,
			)
			.bind(patch.categoryId ?? null, patch.coverMediaId ?? null, id)
			.first<{ category_ok: number; cover_ok: number }>();
		if (!check?.category_ok) throw new ValidationError({ categoryId: "Unknown category." });
		if (!check.cover_ok) throw new ValidationError({ coverMediaId: "Unknown photo." });
	}
	// A published project needs at least one photo (its cover on every card).
	if (patch.status === "published") {
		const photo = await db.prepare(`SELECT 1 AS ok FROM media WHERE project_id = ?1 AND kind = 'image' LIMIT 1`).bind(id).first();
		if (!photo) throw new ValidationError({ status: "Add a photo before publishing." });
	}
	try {
		const row = await db
			.prepare(`UPDATE projects SET ${sets.join(", ")} WHERE id = ?1 RETURNING id`)
			.bind(...values)
			.first<{ id: string }>();
		return row !== null;
	} catch (err) {
		rethrowUnique(err, "That address is already used by another project.");
	}
}

/** Deletes the project and its media rows. Returns the photo keys to remove from R2, or null if it didn't exist. */
export async function adminDeleteProject(db: Db, id: string): Promise<string[] | null> {
	const [keysRes, , , deleted] = await db.batch([
		db.prepare(`SELECT r2_key FROM media WHERE project_id = ?1 AND kind = 'image' AND r2_key IS NOT NULL`).bind(id),
		db.prepare(`UPDATE categories SET cover_media_id = NULL
		            WHERE cover_media_id IN (SELECT id FROM media WHERE project_id = ?1)`).bind(id),
		db.prepare(`DELETE FROM media WHERE project_id = ?1`).bind(id),
		db.prepare(`DELETE FROM projects WHERE id = ?1 RETURNING id`).bind(id),
	]);
	if ((deleted.results as unknown[]).length === 0) return null;
	return (keysRes.results as { r2_key: string }[]).map((r) => r.r2_key);
}

/** Sets sort_order to the position in `ids`. Ids not in the table are ignored. */
export async function adminReorderProjects(db: Db, ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await db.batch(ids.map((id, i) => db.prepare(`UPDATE projects SET sort_order = ?2 WHERE id = ?1`).bind(id, i)));
}

export async function adminAddImage(db: Db, projectId: string, img: NewImage): Promise<ImageMedia> {
	const row = await db
		.prepare(
			`INSERT INTO media (id, project_id, kind, r2_key, width, height, blur_data, alt, sort_order)
			 VALUES (?1, ?2, 'image', ?3, ?4, ?5, ?6, ?7,
			         (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM media WHERE project_id = ?2))
			 ON CONFLICT(id) DO UPDATE SET id = excluded.id
			 WHERE media.project_id = excluded.project_id AND media.r2_key = excluded.r2_key
			 RETURNING *`,
		)
		.bind(img.id, projectId, img.r2Key, img.width, img.height, img.blurData, img.alt)
		.first<MediaRow>()
		.catch((err: unknown) => rethrowUnique(err, "That photo was already saved."));
	await db.prepare(`UPDATE projects SET updated_at = ${NOW} WHERE id = ?1`).bind(projectId).all();
	if (!row) throw new ConflictError("That photo id is already used.");
	const media = rowToMedia(row);
	if (media?.kind !== "image") throw new Error("Photo row didn't save.");
	return media;
}

/** A YouTube video at the end of the project. */
export async function adminAddVideo(db: Db, projectId: string, video: NewVideo & { id: string }): Promise<YouTubeMedia> {
	const row = await db
		.prepare(
			`INSERT INTO media (id, project_id, kind, youtube_id, title, sort_order)
			 VALUES (?1, ?2, 'youtube', ?3, ?4, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM media WHERE project_id = ?2))
			 RETURNING *`,
		)
		.bind(video.id, projectId, video.youtubeId, video.title)
		.first<MediaRow>();
	await db.prepare(`UPDATE projects SET updated_at = ${NOW} WHERE id = ?1`).bind(projectId).all();
	const media = row && rowToMedia(row);
	if (media?.kind !== "youtube") throw new Error("Video didn't save.");
	return media;
}

/** Returns the updated media, or null if it doesn't exist. */
export async function adminUpdateMedia(db: Db, id: string, patch: MediaPatch): Promise<Media | null> {
	const sets: string[] = [];
	const values: unknown[] = [id];
	if (patch.alt !== undefined) {
		values.push(patch.alt);
		sets.push(`alt = ?${values.length}`);
	}
	if (patch.layout !== undefined) {
		values.push(patch.layout);
		sets.push(`layout = ?${values.length}`);
	}
	if (patch.title !== undefined) {
		values.push(patch.title);
		sets.push(`title = ?${values.length}`);
	}
	if (sets.length === 0) {
		const row = await db.prepare(`SELECT * FROM media WHERE id = ?1`).bind(id).first<MediaRow>();
		return row && rowToMedia(row);
	}
	const [res] = await db.batch([
		db.prepare(`UPDATE media SET ${sets.join(", ")} WHERE id = ?1 RETURNING *`).bind(...values),
		db.prepare(`UPDATE projects SET updated_at = ${NOW} WHERE id = (SELECT project_id FROM media WHERE id = ?1)`).bind(id),
	]);
	const row = (res.results as MediaRow[])[0];
	return row ? rowToMedia(row) : null;
}

/** Deletes one media row (clearing it as a cover). Returns its project and R2 key, or null. */
export async function adminDeleteMedia(db: Db, id: string): Promise<{ projectId: string; r2Key: string | null } | null> {
	const last = await db
		.prepare(
			`SELECT 1 AS last FROM media m JOIN projects p ON p.id = m.project_id
			 WHERE m.id = ?1 AND m.kind = 'image' AND p.status = 'published'
			   AND NOT EXISTS (SELECT 1 FROM media o WHERE o.project_id = m.project_id AND o.kind = 'image' AND o.id <> m.id)`,
		)
		.bind(id)
		.first();
	if (last) throw new ValidationError({ media: "This is the project's only photo. Unpublish the project first, or add another photo." });
	const [, , deleted] = await db.batch([
		// The chosen cover is cleared only if it is this photo.
		db.prepare(`UPDATE projects SET cover_media_id = CASE WHEN cover_media_id = ?1 THEN NULL ELSE cover_media_id END, updated_at = ${NOW}
		            WHERE id = (SELECT project_id FROM media WHERE id = ?1)`).bind(id),
		db.prepare(`UPDATE categories SET cover_media_id = NULL WHERE cover_media_id = ?1`).bind(id),
		db.prepare(`DELETE FROM media WHERE id = ?1 RETURNING project_id, r2_key`).bind(id),
	]);
	const row = (deleted.results as { project_id: string; r2_key: string | null }[])[0];
	return row ? { projectId: row.project_id, r2Key: row.r2_key } : null;
}

/** Sets the project's media order to `ids` (ids of other projects are ignored). */
export async function adminReorderMedia(db: Db, projectId: string, ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await db.batch([
		...ids.map((id, i) =>
			db.prepare(`UPDATE media SET sort_order = ?3 WHERE id = ?1 AND project_id = ?2`).bind(id, projectId, i),
		),
		db.prepare(`UPDATE projects SET updated_at = ${NOW} WHERE id = ?1`).bind(projectId),
	]);
}

export async function adminCreateCategory(db: Db, { id, name }: { id: string; name: string }): Promise<Category> {
	const slug = await freeSlug(db, "categories", slugify(name));
	const row = await db
		.prepare(
			`INSERT INTO categories (id, slug, name, sort_order)
			 VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM categories))
			 RETURNING *`,
		)
		.bind(id, slug, name)
		.first<CategoryRow>()
		.catch((err: unknown) => rethrowUnique(err, "That category already exists."));
	if (!row) throw new Error("Category didn't save.");
	return rowToCategory(row);
}

/** A category in the admin's Portfolios tab: counts and the cover it shows (chosen, else automatic). */
export interface AdminCategory extends Category {
	projectCount: number;
	publishedCount: number;
	cover: ImageMedia | null;
	/** True when no cover is chosen (or the chosen one isn't usable) and the first published project's cover shows. */
	autoCover: boolean;
}

/** The first published project's cover in each category (its chosen cover if it's its own photo, else its first photo). */
const AUTO_COVER_SQL = `SELECT c.id AS category_id, m.* FROM categories c
	JOIN media m ON m.id = (
	  SELECT COALESCE(
	    (SELECT pm.id FROM media pm WHERE pm.id = p.cover_media_id AND pm.project_id = p.id AND pm.kind = 'image'),
	    (SELECT pm.id FROM media pm WHERE pm.project_id = p.id AND pm.kind = 'image' ORDER BY pm.sort_order, pm.id LIMIT 1))
	  FROM projects p WHERE p.category_id = c.id AND p.status = 'published'
	  ORDER BY p.sort_order, p.id LIMIT 1)`;

/** Every category, in order, with counts and covers. One round trip. */
export async function adminCategoryOverview(db: Db): Promise<AdminCategory[]> {
	const [catRes, chosenRes, autoRes] = await db.batch([
		db.prepare(
			`SELECT c.*,
			   (SELECT COUNT(*) FROM projects p WHERE p.category_id = c.id) AS project_count,
			   (SELECT COUNT(*) FROM projects p WHERE p.category_id = c.id AND p.status = 'published') AS published_count
			 FROM categories c ORDER BY c.sort_order, c.id`,
		),
		// A chosen cover counts only if its project is published (else the site falls back too).
		db.prepare(
			`SELECT c.id AS category_id, m.* FROM categories c
			 JOIN media m ON m.id = c.cover_media_id AND m.kind = 'image'
			 JOIN projects p ON p.id = m.project_id AND p.status = 'published'`,
		),
		db.prepare(AUTO_COVER_SQL),
	]);
	const covers = (res: { results: unknown[] }) => {
		const map = new Map<string, ImageMedia>();
		for (const r of res.results as (MediaRow & { category_id: string })[]) {
			const m = rowToMedia(r);
			if (m?.kind === "image") map.set(r.category_id, m);
		}
		return map;
	};
	const chosen = covers(chosenRes);
	const auto = covers(autoRes);
	return (catRes.results as (CategoryRow & { project_count: number; published_count: number })[]).map((r) => {
		const pick = chosen.get(r.id);
		return {
			...rowToCategory(r),
			projectCount: Number(r.project_count) || 0,
			publishedCount: Number(r.published_count) || 0,
			cover: pick ?? auto.get(r.id) ?? null,
			autoCover: !pick,
		};
	});
}

/** Services link to a category by slug: keep them pointing at it after a rename (or at nothing after a delete). */
async function retargetServices(db: Db, from: string, to: string | null): Promise<void> {
	const row = await db.prepare(`SELECT value FROM settings WHERE key = 'services'`).first<{ value: string }>();
	if (!row) return;
	let list: unknown;
	try {
		list = JSON.parse(row.value);
	} catch {
		return;
	}
	if (!Array.isArray(list)) return;
	let changed = false;
	const next = list.map((s) => {
		if (s && typeof s === "object" && (s as { categorySlug?: unknown }).categorySlug === from) {
			changed = true;
			return { ...s, categorySlug: to };
		}
		return s;
	});
	if (changed) await db.prepare(`UPDATE settings SET value = ?1 WHERE key = 'services'`).bind(JSON.stringify(next)).all();
}

/** Updates a category. Returns its slug before and after, or null if it doesn't exist. */
export async function adminUpdateCategory(db: Db, id: string, patch: CategoryPatch): Promise<{ before: string; after: string } | null> {
	const current = await db.prepare(`SELECT slug FROM categories WHERE id = ?1`).bind(id).first<{ slug: string }>();
	if (!current) return null;
	if (patch.coverMediaId) {
		const ok = await db.prepare(`SELECT 1 AS ok FROM media WHERE id = ?1 AND kind = 'image'`).bind(patch.coverMediaId).first<{ ok: number }>();
		if (!ok) throw new ValidationError({ coverMediaId: "Unknown photo." });
	}
	const sets: string[] = [];
	const values: unknown[] = [];
	const col = (name: string, v: unknown) => {
		values.push(v);
		sets.push(`${name} = ?${values.length + 1}`);
	};
	if (patch.name !== undefined) col("name", patch.name);
	if (patch.slug !== undefined) col("slug", patch.slug);
	if (patch.description !== undefined) col("description", patch.description);
	if (patch.coverMediaId !== undefined) col("cover_media_id", patch.coverMediaId);
	if (sets.length > 0) {
		await db
			.prepare(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?1`)
			.bind(id, ...values)
			.all()
			.catch((err: unknown) => rethrowUnique(err, "Another portfolio already uses that address."));
	}
	const after = patch.slug ?? current.slug;
	if (after !== current.slug) await retargetServices(db, current.slug, after);
	return { before: current.slug, after };
}

/** Deletes a category; its projects become uncategorised. Returns its slug, or null if it didn't exist. */
export async function adminDeleteCategory(db: Db, id: string): Promise<string | null> {
	const [, deleted] = await db.batch([
		db.prepare(`UPDATE projects SET category_id = NULL, updated_at = ${NOW} WHERE category_id = ?1`).bind(id),
		db.prepare(`DELETE FROM categories WHERE id = ?1 RETURNING slug`).bind(id),
	]);
	const slug = (deleted.results as { slug: string }[])[0]?.slug ?? null;
	if (slug) await retargetServices(db, slug, null);
	return slug;
}

/** Sets sort_order to the position in `ids`. */
export async function adminReorderCategories(db: Db, ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await db.batch(ids.map((id, i) => db.prepare(`UPDATE categories SET sort_order = ?1 WHERE id = ?2`).bind(i, id)));
}

/** What a publish of this project touches: its slug, status, category, the projects listing it as related and its review links. */
export interface PublishState {
	slug: string;
	published: boolean;
	category: { slug: string } | null;
	relatedTo: { slug: string }[];
	/** Codes of its active review links: their pages show its title and cover, even while it's a draft. */
	reviewCodes: string[];
}

export async function adminPublishState(db: Db, id: string): Promise<PublishState | null> {
	const [projectRes, listRes, linkRes] = await db.batch([
		db.prepare(`SELECT p.slug, p.status, c.slug AS cat_slug FROM projects p
		            LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?1`).bind(id),
		db.prepare(`SELECT id, slug FROM projects WHERE status = 'published' ORDER BY sort_order, id`),
		db.prepare(`SELECT code FROM review_links WHERE project_id = ?1 AND active = 1`).bind(id),
	]);
	const row = (projectRes.results as { slug: string; status: string; cat_slug: string | null }[])[0];
	if (!row) return null;
	const list = listRes.results as { id: string; slug: string }[];
	const relatedTo = list.filter((p) => p.id !== id && pickRelated(list, p.slug).some((r) => r.id === id));
	return {
		slug: row.slug,
		published: row.status === "published",
		category: row.cat_slug ? { slug: row.cat_slug } : null,
		relatedTo: relatedTo.map((p) => ({ slug: p.slug })),
		reviewCodes: (linkRes.results as { code: string }[]).map((r) => r.code),
	};
}

/** The home hero holds at most this many photos (left, middle, right). */
export const HERO_MAX = 3;

/** The hero photo ids, in display order (the `hero` setting). Ids of deleted photos are dropped. */
export async function adminGetHero(db: Db): Promise<string[]> {
	const [settingRes, mediaRes] = await db.batch([
		db.prepare(`SELECT value FROM settings WHERE key = 'hero'`),
		db.prepare(
			`SELECT m.id FROM media m
			 JOIN json_each(COALESCE((SELECT value FROM settings WHERE key = 'hero'), '[]')) j ON j.value = m.id
			 WHERE m.kind = 'image' ORDER BY j.key`,
		),
	]);
	if ((settingRes.results as unknown[]).length === 0) return [];
	return (mediaRes.results as { id: string }[]).map((r) => r.id);
}

/** The hero photos themselves, in display order, with their project (for the hero editor). */
export async function adminGetHeroPhotos(db: Db): Promise<AdminPhoto[]> {
	const { results } = await db
		.prepare(
			`SELECT m.*, p.title AS p_title, p.status AS p_status FROM media m
			 JOIN projects p ON p.id = m.project_id
			 JOIN json_each(COALESCE((SELECT value FROM settings WHERE key = 'hero'), '[]')) j ON j.value = m.id
			 WHERE m.kind = 'image' ORDER BY j.key`,
		)
		.all<MediaRow & { p_title: string; p_status: string }>();
	return results.flatMap((r) => {
		const m = rowToMedia(r);
		return m?.kind === "image" ? [{ media: m, projectTitle: r.p_title, published: r.p_status === "published" }] : [];
	});
}

/** Replaces the hero photos. Each id must be a stored photo. */
export async function adminSetHero(db: Db, ids: string[]): Promise<string[]> {
	if (ids.length > HERO_MAX) throw new ValidationError({ ids: `The hero holds ${HERO_MAX} photos.` });
	if (ids.length > 0) {
		const { results } = await db
			.prepare(`SELECT id FROM media WHERE kind = 'image' AND id IN (${ids.map((_, i) => `?${i + 1}`).join(", ")})`)
			.bind(...ids)
			.all<{ id: string }>();
		if (results.length !== ids.length) throw new ValidationError({ ids: "That photo no longer exists." });
	}
	await db
		.prepare(`INSERT INTO settings (key, value) VALUES ('hero', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
		.bind(JSON.stringify(ids))
		.all();
	return ids;
}

// ---------- site settings ----------

/** Every setting (drafts don't apply), plus the photos chosen for services, for the settings editor. One round trip. */
export async function adminGetSettings(db: Db): Promise<{ settings: Settings; photos: Record<string, ImageMedia> }> {
	const [settingRes, photoRes] = await db.batch([
		db.prepare(`SELECT key, value FROM settings`),
		db.prepare(
			`SELECT m.* FROM media m WHERE m.kind = 'image' AND m.id IN (
			   SELECT json_extract(j.value, '$.mediaId')
			   FROM json_each(COALESCE((SELECT value FROM settings WHERE key = 'services'), '[]')) j
			 )`,
		),
	]);
	const photos: Record<string, ImageMedia> = {};
	for (const r of photoRes.results as MediaRow[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") photos[m.id] = m;
	}
	const settings = parseSettings(settingRes.results as SettingRow[]);
	// A service whose photo was deleted shows as "no photo chosen", so the editor flags that service.
	settings.services = settings.services.map((s) => (s.mediaId && !photos[s.mediaId] ? { ...s, mediaId: null } : s));
	return { settings, photos };
}

/** Saves the fields in `patch` (already validated). Service photos must exist. One batch. */
export async function adminSetSettings(db: Db, patch: SettingsPatch): Promise<void> {
	const mediaIds = [...new Set((patch.services ?? []).flatMap((s) => (s.mediaId ? [s.mediaId] : [])))];
	if (mediaIds.length > 0) {
		const { results } = await db
			.prepare(`SELECT id FROM media WHERE kind = 'image' AND id IN (${mediaIds.map((_, i) => `?${i + 1}`).join(", ")})`)
			.bind(...mediaIds)
			.all<{ id: string }>();
		const found = new Set(results.map((r) => r.id));
		const errors: Record<string, string> = {};
		(patch.services ?? []).forEach((s, i) => {
			if (s.mediaId && !found.has(s.mediaId)) errors[`services.${i}.mediaId`] = "This photo was deleted. Choose another.";
		});
		if (Object.keys(errors).length > 0) throw new ValidationError({ services: "A chosen photo no longer exists.", ...errors });
	}
	const rows = settingsToRows(patch);
	if (rows.length === 0) return;
	await db.batch([
		...(patch.trusted !== undefined || patch.aboutPhoto !== undefined || patch.homeVideo !== undefined ? [queuePreviousSitePhotos(db)] : []),
		...rows.map((r) =>
			db.prepare(`INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(r.key, r.value),
		),
	]);
}

export interface AdminPhoto {
	media: ImageMedia;
	projectTitle: string;
	published: boolean;
}

/** Photos for the picker, newest first. `hasMore` when another page exists. */
export async function adminListPhotos(
	db: Db,
	{ limit = 60, offset = 0, categoryId = null }: { limit?: number; offset?: number; categoryId?: string | null } = {},
): Promise<{ photos: AdminPhoto[]; hasMore: boolean }> {
	const { results } = await db
		.prepare(
			`SELECT m.*, p.title AS p_title, p.status AS p_status FROM media m
			 JOIN projects p ON p.id = m.project_id
			 WHERE m.kind = 'image' AND (?3 IS NULL OR p.category_id = ?3)
			 ORDER BY m.created_at DESC, m.id LIMIT ?1 OFFSET ?2`,
		)
		.bind(limit + 1, offset, categoryId)
		.all<MediaRow & { p_title: string; p_status: string }>();
	const photos = results.slice(0, limit).flatMap((r) => {
		const m = rowToMedia(r);
		return m?.kind === "image" ? [{ media: m, projectTitle: r.p_title, published: r.p_status === "published" }] : [];
	});
	return { photos, hasMore: results.length > limit };
}
