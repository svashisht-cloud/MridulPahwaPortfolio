/**
 * Data access for the public site. Reads sample data today; swaps to D1 later
 * without changing callers. Only published projects are ever returned.
 */
import { SAMPLE_PROJECTS } from "./sample-data";
import type { ImageMedia, ProjectWithMedia } from "./types";

const bySortOrder = (a: ProjectWithMedia, b: ProjectWithMedia) => a.sortOrder - b.sortOrder;

export function getPublishedProjects(): ProjectWithMedia[] {
	return SAMPLE_PROJECTS.filter((p) => p.status === "published").sort(bySortOrder);
}

export function getProjectBySlug(slug: string): ProjectWithMedia | undefined {
	return getPublishedProjects().find((p) => p.slug === slug);
}

/** The next `count` published projects after `slug` in sort order, wrapping around. */
export function getRelatedProjects(slug: string, count = 3): ProjectWithMedia[] {
	const all = getPublishedProjects();
	const i = all.findIndex((p) => p.slug === slug);
	if (i === -1) return all.slice(0, count);
	const others = [...all.slice(i + 1), ...all.slice(0, i)];
	return others.slice(0, count);
}

/** The project's cover photo (falls back to its first photo). */
export function getCover(project: ProjectWithMedia): ImageMedia | undefined {
	const images = project.media.filter((m): m is ImageMedia => m.kind === "image");
	return images.find((m) => m.id === project.coverMediaId) ?? images[0];
}

export interface Category {
	slug: string; // url-safe, e.g. "editorial"
	label: string; // display, e.g. "Editorial"
	projects: ProjectWithMedia[];
}

const toSlug = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
const toLabel = (s: string) => s.replace(/(^|\s|-)\S/g, (c) => c.toUpperCase());

/** Categories that have at least one published project, in first-appearance order. */
export function getCategories(): Category[] {
	const map = new Map<string, Category>();
	for (const p of getPublishedProjects()) {
		if (!p.category) continue;
		const slug = toSlug(p.category);
		if (!map.has(slug)) map.set(slug, { slug, label: toLabel(p.category), projects: [] });
		map.get(slug)!.projects.push(p);
	}
	return [...map.values()];
}

export function getCategory(slug: string): Category | undefined {
	return getCategories().find((c) => c.slug === slug);
}

/** Tiny, serialisable index for the client-side search overlay. */
export interface SearchEntry {
	slug: string;
	title: string;
	category: string | null;
	description: string | null;
}

export function getSearchIndex(): SearchEntry[] {
	return getPublishedProjects().map((p) => ({
		slug: p.slug,
		title: p.title,
		category: p.category ? toLabel(p.category) : null,
		description: p.description,
	}));
}
