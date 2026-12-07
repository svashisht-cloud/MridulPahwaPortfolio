/**
 * Every SQL read the public site makes. Each function takes the database, so
 * tests can run the same SQL against a local SQLite. Each function is at most
 * one round trip: several statements go through one `db.batch()`.
 * Only published projects are ever returned.
 */
import { PORTRAIT_MAX_RATIO } from "../layout-config";
import type {
	CategoryWithProjects,
	HeroPanel,
	ImageMedia,
	MenuCategory,
	ProjectCard,
	ProjectWithMedia,
	SearchEntry,
	Settings,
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
SELECT p.id, p.slug, p.title, p.category_id, c.slug AS cat_slug, c.name AS cat_name,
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

/** Projects grid (`/work`), or one category's grid. */
export async function queryProjectCards(db: Db): Promise<ProjectCard[]> {
	const { results } = await db
		.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`)
		.all<ProjectCardRow>();
	return results.map(rowToProjectCard);
}

/** Home slides: featured, published projects in home order, only those with a cover photo. */
const HOME_ORDER = "p.home_order IS NULL, p.home_order, p.sort_order, p.id";

/** How many photos the home hero shows side by side. */
export const HERO_PANELS = 3;

/**
 * Home page data in one round trip: the featured slides (home order, each with
 * a cover) and the hero panels, in display order (left to right).
 *
 * Hero: the photos chosen in the admin (the `hero` setting), if any of them
 * are in published projects. Otherwise automatic: the first portrait of each of
 * the first featured projects (portraits suit tall panels), else its cover,
 * with the third in the middle.
 */
export async function queryHome(db: Db): Promise<{ slides: ProjectCard[]; hero: HeroPanel[] }> {
	const [slideRes, portraitRes, chosenRes] = await db.batch([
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
	]);
	const slides = (slideRes.results as ProjectCardRow[]).map(rowToProjectCard).filter((c) => c.cover);

	const chosen: HeroPanel[] = [];
	for (const r of chosenRes.results as (MediaRow & { p_slug: string; p_title: string })[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") chosen.push({ project: { slug: r.p_slug, title: r.p_title }, image: m });
	}
	if (chosen.length > 0) return { slides, hero: chosen };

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
	return { slides, hero: auto.length === 3 ? [auto[0], auto[2], auto[1]] : auto };
}

/** Featured slides only (see queryHome). */
export async function queryHomeSlides(db: Db): Promise<ProjectCard[]> {
	return (await queryHome(db)).slides;
}

/** One published project with its media and the list it picks related projects from. One round trip. */
export async function queryProject(
	db: Db,
	slug: string,
): Promise<{ project: ProjectWithMedia; related: RelatedEntry[] } | null> {
	const [projectRes, mediaRes, listRes] = await db.batch([
		db.prepare(`${PROJECT_SELECT} WHERE p.slug = ?1 AND ${PUBLISHED}`).bind(slug),
		db
			.prepare(
				`SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id
				 WHERE p.slug = ?1 AND ${PUBLISHED} ORDER BY m.sort_order, m.id`,
			)
			.bind(slug),
		db.prepare(`SELECT p.id, p.slug, p.title FROM projects p WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`),
	]);
	const row = (projectRes.results as ProjectRow[])[0];
	if (!row) return null;
	const project: ProjectWithMedia = { ...rowToProject(row), media: rowsToMedia(mediaRes.results as MediaRow[]) };
	return { project, related: pickRelated(listRes.results as RelatedEntry[], slug) };
}

/** Categories with at least one published project, each with a cover and a count. One round trip. */
export async function queryCategories(db: Db): Promise<CategoryWithProjects[]> {
	const [catRes, cardRes, coverRes] = await db.batch([
		db.prepare(
			`SELECT c.* FROM categories c
			 WHERE EXISTS (SELECT 1 FROM projects p WHERE p.category_id = c.id AND ${PUBLISHED})
			 ORDER BY c.sort_order, c.id`,
		),
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} ORDER BY p.sort_order, p.id`),
		db.prepare(
			`SELECT c.id AS category_id, m.* FROM categories c
			 JOIN media m ON m.id = c.cover_media_id AND m.kind = 'image'`,
		),
	]);
	const cards = (cardRes.results as ProjectCardRow[]).map(rowToProjectCard);
	const explicitCovers = new Map<string, ImageMedia>();
	for (const r of coverRes.results as (MediaRow & { category_id: string })[]) {
		const m = rowToMedia(r);
		if (m?.kind === "image") explicitCovers.set(r.category_id, m);
	}
	return (catRes.results as CategoryRow[]).map((r) => {
		const inCategory = cards.filter((p) => p.category?.id === r.id);
		return {
			...rowToCategory(r),
			cover: explicitCovers.get(r.id) ?? inCategory[0]?.cover ?? null,
			projectCount: inCategory.length,
		};
	});
}

/** One category page: the category and its published projects, or null if it has none. One round trip. */
export async function queryCategory(
	db: Db,
	slug: string,
): Promise<{ category: CategoryWithProjects; projects: ProjectCard[] } | null> {
	const [catRes, cardRes] = await db.batch([
		db.prepare(`SELECT * FROM categories WHERE slug = ?1`).bind(slug),
		db.prepare(`${CARD_SELECT} WHERE ${PUBLISHED} AND c.slug = ?1 ORDER BY p.sort_order, p.id`).bind(slug),
	]);
	const row = (catRes.results as CategoryRow[])[0];
	const projects = (cardRes.results as ProjectCardRow[]).map(rowToProjectCard);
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

