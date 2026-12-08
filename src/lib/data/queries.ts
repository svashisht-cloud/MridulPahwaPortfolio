/**
 * Every SQL read the public site makes. Each function takes the database, so
 * tests can run the same SQL against a local SQLite. Each function is at most
 * one round trip: several statements go through one `db.batch()`.
 * Only published projects are ever returned.
 */
import { PORTRAIT_MAX_RATIO } from "../layout-config";
import type {
	Review,
	CategoryWithProjects,
	HeroPanel,
	ImageMedia,
	MenuCategory,
	ProjectCard,
	ProjectWithMedia,
	SearchEntry,
	Settings,
	StripFrame,
} from "../types";
import {
	parseSettings,
	rowToCategory,
	rowToProject,
	rowToMedia,
	rowToProjectCard,
	rowsToMedia,
	type CategoryRow,
	type MediaRow,
	type ProjectCardRow,
	type ProjectRow,
	type SettingRow,
} from "./mappers";
import { pickRelated, type RelatedEntry } from "./related";
import { homeReviewsStatement, projectReviewsStatement, reviewLinkStatement, rowToReviewLinkPage, rowsToReviews, type ReviewLinkPage } from "./reviews";

/** The subset of D1's API used here (lets tests plug in another SQLite). */
export interface Db {
	prepare(sql: string): Stmt;
	batch<T = unknown>(statements: Stmt[]): Promise<{ results: T[] }[]>;
}
export interface Stmt {
	bind(...values: unknown[]): Stmt;
	all<T = unknown>(): Promise<{ results: T[] }>;
	first<T = unknown>(): Promise<T | null>;
}

const PUBLISHED = "p.status = 'published'";

/** Card columns: project, its category, and its cover photo (the chosen cover, else its first photo). */
const CARD_SELECT = `
SELECT p.id, p.slug, p.title, p.client, p.category_id, p.shoot_date, c.slug AS cat_slug, c.name AS cat_name,
       m.id AS cv_id, m.r2_key AS cv_r2_key, m.width AS cv_width, m.height AS cv_height,
       m.blur_data AS cv_blur_data, m.alt AS cv_alt, m.layout AS cv_layout,
       m.sort_order AS cv_sort_order, m.created_at AS cv_created_at
FROM projects p
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN media m ON m.id = COALESCE(
	(SELECT id FROM media WHERE id = p.cover_media_id AND project_id = p.id AND kind = 'image'),
	(SELECT id FROM media WHERE project_id = p.id AND kind = 'image' ORDER BY sort_order, id LIMIT 1)
)`;

const PROJECT_SELECT = `
SELECT p.*, c.slug AS cat_slug, c.name AS cat_name
FROM projects p
LEFT JOIN categories c ON c.id = p.category_id`;

/** How many extra photos a grid card flips through on hover. */
export const PEEK_COUNT = 3;

/**
 * The first few photos of each published project (optionally one category's),
 * for the cards' hover flip-through. One more than PEEK_COUNT, so there are
 * still enough once the cover is left out.
 */
function peekStatement(db: Db, categorySlug?: string): Stmt {
	const sql = `SELECT * FROM (
		SELECT m.*, ROW_NUMBER() OVER (PARTITION BY m.project_id ORDER BY m.sort_order, m.id) AS rn
		FROM media m
		JOIN projects p ON p.id = m.project_id
		${categorySlug ? "JOIN categories c ON c.id = p.category_id AND c.slug = ?1" : ""}
		WHERE ${PUBLISHED} AND m.kind = 'image'
	) WHERE rn <= ${PEEK_COUNT + 1}`;
	return categorySlug ? db.prepare(sql).bind(categorySlug) : db.prepare(sql);
}

/** Cards with their peek photos (never the cover). */
function withPeek(cardRows: ProjectCardRow[], peekRows: MediaRow[]): ProjectCard[] {
	const byProject = new Map<string, ImageMedia[]>();
	for (const r of peekRows) {
		const m = rowToMedia(r);
		if (m?.kind !== "image") continue;
		const list = byProject.get(r.project_id) ?? [];
		list.push(m);
		byProject.set(r.project_id, list);
	}
	return cardRows.map((row) => {
		const card = rowToProjectCard(row);
		card.peek = (byProject.get(card.id) ?? []).filter((m) => m.id !== card.cover?.id).slice(0, PEEK_COUNT);
		return card;
	});
}

/** Projects grid (`/work`), with each card's peek photos. One round trip. */
export async function queryProjectCards(db: Db): Promise<ProjectCard[]> {
	const [cardRes, peekRes] = await db.batch([
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`),
		peekStatement(db),
	]);
	return withPeek(cardRes.results as ProjectCardRow[], peekRes.results as MediaRow[]);
}

/** How many projects the review page's thank-you suggests. */
export const REVIEW_PAGE_PROJECTS = 3;

/**
 * The review page in one round trip: the link (when there is a code; null if
 * unknown or switched off) and the first few published projects, for the
 * thank-you's "see the work".
 */
export async function queryReviewPage(db: Db, code: string | null): Promise<{ link: ReviewLinkPage | null; projects: ProjectCard[] }> {
	const cards = db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id LIMIT ${REVIEW_PAGE_PROJECTS + 1}`);
	const [cardRes, linkRes] = await db.batch(code ? [cards, reviewLinkStatement(db, code)] : [cards]);
	return {
		link: linkRes ? rowToReviewLinkPage(linkRes.results[0] as Parameters<typeof rowToReviewLinkPage>[0]) : null,
		projects: withPeek(cardRes.results as ProjectCardRow[], []),
	};
}

/** Home slides: featured, published projects in home order, only those with a cover photo. */
const HOME_ORDER = "p.home_order IS NULL, p.home_order, p.sort_order, p.id";

/** How many photos the home hero shows side by side. */
export const HERO_PANELS = 3;
/** The home film strip: up to this many photos from each featured project, and at most STRIP_MAX in all. */
export const STRIP_PER_PROJECT = 3;
export const STRIP_MAX = 12;

/**
 * Home page data in one round trip: the featured slides (home order, each with
 * a cover) and the hero panels, in display order (left to right).
 *
 * Hero: the photos chosen in the admin (the `hero` setting), if any of them
 * are in published projects. Otherwise automatic: the first portrait of each of
 * the first featured projects (portraits suit tall panels), else its cover,
 * with the third in the middle.
 */
export async function queryHome(db: Db): Promise<{ slides: ProjectCard[]; hero: HeroPanel[]; strip: StripFrame[]; reviews: Review[] }> {
	const [slideRes, portraitRes, chosenRes, stripRes, reviewRes] = await db.batch([
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} AND p.featured = 1 ORDER BY ${HOME_ORDER}`),
		db
			.prepare(
				`SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id
				 WHERE ${PUBLISHED} AND p.featured = 1 AND m.kind = 'image'
				   AND m.width > 0 AND m.height > 0 AND CAST(m.width AS REAL) / m.height <= ?1
				 ORDER BY ${HOME_ORDER}, m.sort_order, m.id`,
			)
			.bind(PORTRAIT_MAX_RATIO),
		db.prepare(
			`SELECT m.*, p.slug AS p_slug, p.title AS p_title FROM media m
			 JOIN projects p ON p.id = m.project_id
			 JOIN json_each(COALESCE((SELECT value FROM settings WHERE key = 'hero'), '[]')) j ON j.value = m.id
			 WHERE ${PUBLISHED} AND m.kind = 'image'
			 ORDER BY j.key LIMIT ${HERO_PANELS}`,
		),
		// Film strip: the first few photos of each featured project, taken round-robin (1st of each, then 2nd...).
		db.prepare(
			`SELECT * FROM (
			   SELECT m.*, p.slug AS p_slug, p.title AS p_title, p.home_order AS o_home, p.sort_order AS o_sort,
			          ROW_NUMBER() OVER (PARTITION BY m.project_id ORDER BY m.sort_order, m.id) AS rn
			   FROM media m JOIN projects p ON p.id = m.project_id
			   WHERE ${PUBLISHED} AND p.featured = 1 AND m.kind = 'image'
			 ) WHERE rn <= ${STRIP_PER_PROJECT}
			 ORDER BY rn, o_home IS NULL, o_home, o_sort, project_id LIMIT ${STRIP_MAX}`,
		),
		homeReviewsStatement(db),
	]);
	const reviews = rowsToReviews(reviewRes.results);
	const slides = (slideRes.results as ProjectCardRow[]).map(rowToProjectCard).filter((c) => c.cover);
	const strip: StripFrame[] = [];
	for (const r of stripRes.results as (MediaRow & { p_slug: string; p_title: string })[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") strip.push({ project: { slug: r.p_slug, title: r.p_title }, image: m });
	}

	const chosen: HeroPanel[] = [];
	for (const r of chosenRes.results as (MediaRow & { p_slug: string; p_title: string })[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") chosen.push({ project: { slug: r.p_slug, title: r.p_title }, image: m });
	}
	if (chosen.length > 0) return { slides, hero: chosen, strip, reviews };

	const firstPortrait = new Map<string, ImageMedia>();
	for (const r of portraitRes.results as MediaRow[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image" && !firstPortrait.has(m.projectId)) firstPortrait.set(m.projectId, m);
	}
	const auto = slides.slice(0, HERO_PANELS).map((s) => ({
		project: { slug: s.slug, title: s.title },
		image: firstPortrait.get(s.id) ?? s.cover!,
	}));
	// Three: put the third in the middle (behind the headline).
	return { slides, hero: auto.length === 3 ? [auto[0], auto[2], auto[1]] : auto, strip, reviews };
}

/** Featured slides only (see queryHome). */
export async function queryHomeSlides(db: Db): Promise<ProjectCard[]> {
	return (await queryHome(db)).slides;
}

/** One published project with its media and the list it picks related projects from. One round trip. */
export async function queryProject(
	db: Db,
	slug: string,
): Promise<{ project: ProjectWithMedia; related: RelatedEntry[]; reviews: Review[] } | null> {
	const [projectRes, mediaRes, listRes, reviewRes] = await db.batch([
		db.prepare(`${PROJECT_SELECT} WHERE p.slug = ?1 AND ${PUBLISHED}`).bind(slug),
		db
			.prepare(
				`SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id
				 WHERE p.slug = ?1 AND ${PUBLISHED} ORDER BY m.sort_order, m.id`,
			)
			.bind(slug),
		db.prepare(`SELECT p.id, p.slug, p.title FROM projects p WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`),
		projectReviewsStatement(db, slug),
	]);
	const row = (projectRes.results as ProjectRow[])[0];
	if (!row) return null;
	const project: ProjectWithMedia = { ...rowToProject(row), media: rowsToMedia(mediaRes.results as MediaRow[]) };
	return { project, related: pickRelated(listRes.results as RelatedEntry[], slug), reviews: rowsToReviews(reviewRes.results) };
}

/** The three statements behind queryCategories(), so other batches can include them. */
function categoryStatements(db: Db) {
	return [
		db.prepare(
			`SELECT c.* FROM categories c
			 WHERE EXISTS (SELECT 1 FROM projects p WHERE p.category_id = c.id AND ${PUBLISHED})
			 ORDER BY c.sort_order, c.id`,
		),
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`),
		db.prepare(
			// A chosen cover shows only while its project is published; else the first project's cover does.
			`SELECT c.id AS category_id, m.* FROM categories c
			 JOIN media m ON m.id = c.cover_media_id AND m.kind = 'image'
			 JOIN projects p ON p.id = m.project_id AND ${PUBLISHED}`,
		),
	] as const;
}

function assembleCategories(catRows: unknown[], cardRows: unknown[], coverRows: unknown[]): CategoryWithProjects[] {
	const cards = (cardRows as ProjectCardRow[]).map(rowToProjectCard);
	const explicitCovers = new Map<string, ImageMedia>();
	for (const r of coverRows as (MediaRow & { category_id: string })[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") explicitCovers.set(r.category_id, m);
	}
	return (catRows as CategoryRow[]).map((r) => {
		const inCategory = cards.filter((p) => p.category?.id === r.id);
		return {
			...rowToCategory(r),
			cover: explicitCovers.get(r.id) ?? inCategory[0]?.cover ?? null,
			projectCount: inCategory.length,
		};
	});
}

/** Categories with at least one published project, each with a cover and a count. One round trip. */
export async function queryCategories(db: Db): Promise<CategoryWithProjects[]> {
	const [catRes, cardRes, coverRes] = await db.batch([...categoryStatements(db)]);
	return assembleCategories(catRes.results, cardRes.results, coverRes.results);
}

/**
 * /services: the photos chosen for services (the `services` setting's
 * `mediaId`s, from published projects only) and the categories with their
 * covers (the fallback photo and the "See the work" link). One round trip.
 */
export async function queryServicePhotos(db: Db): Promise<{ photos: Record<string, ImageMedia>; categories: CategoryWithProjects[] }> {
	const [chosenRes, catRes, cardRes, coverRes] = await db.batch([
		db.prepare(
			`SELECT m.* FROM media m
			 JOIN projects p ON p.id = m.project_id
			 WHERE ${PUBLISHED} AND m.kind = 'image' AND m.id IN (
			   SELECT json_extract(j.value, '$.mediaId')
			   FROM json_each(COALESCE((SELECT value FROM settings WHERE key = 'services'), '[]')) j
			 )`,
		),
		...categoryStatements(db),
	]);
	const photos: Record<string, ImageMedia> = {};
	for (const r of chosenRes.results as MediaRow[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") photos[m.id] = m;
	}
	return { photos, categories: assembleCategories(catRes.results, cardRes.results, coverRes.results) };
}

/** One category page: the category and its published projects, or null if it has none. One round trip. */
export async function queryCategory(
	db: Db,
	slug: string,
): Promise<{ category: CategoryWithProjects; projects: ProjectCard[] } | null> {
	const [catRes, cardRes, peekRes] = await db.batch([
		db.prepare(`SELECT * FROM categories WHERE slug = ?1`).bind(slug),
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} AND c.slug = ?1 ORDER BY p.sort_order, p.id`).bind(slug),
		peekStatement(db, slug),
	]);
	const row = (catRes.results as CategoryRow[])[0];
	const projects = withPeek(cardRes.results as ProjectCardRow[], peekRes.results as MediaRow[]);
	if (!row || projects.length === 0) return null;
	return { category: { ...rowToCategory(row), cover: projects[0].cover, projectCount: projects.length }, projects };
}

/** Build-time params. */
export async function queryProjectSlugs(db: Db): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT p.slug FROM projects p WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`)
		.all<{ slug: string }>();
	return results.map((r) => r.slug);
}

export async function queryCategorySlugs(db: Db): Promise<string[]> {
	return (await queryCategories(db)).map((c) => c.slug);
}

export async function querySearchIndex(db: Db): Promise<SearchEntry[]> {
	const { results } = await db
		.prepare(
			`SELECT p.slug, p.title, c.name AS category, p.description
			 FROM projects p LEFT JOIN categories c ON c.id = p.category_id
			 WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`,
		)
		.all<SearchEntry>();
	return results.map((r) => ({ slug: r.slug, title: r.title, category: r.category ?? null, description: r.description ?? null }));
}

export async function querySettings(db: Db): Promise<Settings> {
	const { results } = await db.prepare(`SELECT key, value FROM settings`).all<SettingRow>();
	return parseSettings(results);
}

/**
 * Everything the site frame (header, menu, footer) needs, in one round trip:
 * settings and the menu's categories (those with published work, in order).
 */
export async function queryChrome(db: Db): Promise<{ settings: Settings; menuCategories: MenuCategory[] }> {
	const [settingRes, catRes] = await db.batch([
		db.prepare(`SELECT key, value FROM settings`),
		db.prepare(
			`SELECT c.slug, c.name FROM categories c
			 WHERE EXISTS (SELECT 1 FROM projects p WHERE p.category_id = c.id AND ${PUBLISHED})
			 ORDER BY c.sort_order, c.id`,
		),
	]);
	return {
		settings: parseSettings(settingRes.results as SettingRow[]),
		menuCategories: (catRes.results as MenuCategory[]).map((c) => ({ slug: c.slug, name: c.name })),
	};
}

