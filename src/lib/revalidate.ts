/**
 * On-demand revalidation. Pages are rendered once and served from the page
 * cache; a publish calls `revalidateContent()` with the paths it changed, and
 * only those paths re-render, on their next request.
 */
import { revalidatePath } from "next/cache";

export const MAX_REVALIDATE_PATHS = 50;

/** Every path a publish of this project can change. `relatedTo` = projects whose "More projects" row lists it. */
export function pathsForProject(
	project: { slug: string; category: { slug: string } | null },
	relatedTo: { slug: string }[] = [],
): string[] {
	const paths = [
		`/work/${project.slug}`,
		"/work",
		"/",
		"/portfolios",
		"/services",
		"/search-index.json",
		// Pages that show project titles, links or covers: the About polaroids, review cards, the review form's picks.
		"/about",
		"/reviews",
		"/review",
		...(project.category ? [`/portfolios/${project.category.slug}`] : []),
		...relatedTo.map((p) => `/work/${p.slug}`),
	];
	return [...new Set(paths)];
}

/**
 * Whether a change to one project can change the site menu's category list
 * (categories with published work), which is on every page. True when the
 * project's published category differs before and after: publish, unpublish,
 * delete, or a category change while published. Conservative by design.
 */
export function menuMayChange(
	before: { published: boolean; category: { slug: string } | null } | null,
	after: { published: boolean; category: { slug: string } | null } | null,
): boolean {
	const cat = (s: typeof before) => (s?.published ? (s.category?.slug ?? null) : null);
	return cat(before) !== cat(after);
}

/** Valid paths: start with one "/", at most 1024 chars, no query or fragment. */
export function isRevalidatablePath(p: unknown): p is string {
	return typeof p === "string" && /^\/(?!\/)[^?#\s]*$/.test(p) && p.length <= 1024;
}

/**
 * Marks each path stale. Must run in a Route Handler or Server Action.
 * Settings (header and footer) affect every page: pass "/" with `layout`.
 */
export function revalidateContent(paths: string[], { layout = false }: { layout?: boolean } = {}): string[] {
	const unique = [...new Set(paths)].filter(isRevalidatablePath).slice(0, MAX_REVALIDATE_PATHS);
	for (const p of unique) revalidatePath(p, layout ? "layout" : undefined);
	return unique;
}

/** Pages a review change shows on: home, /reviews, and the project pages it is (or was) attached to. */
export function pathsForReview(projectSlugs: (string | null)[]): string[] {
	return [...new Set(["/", "/reviews", ...projectSlugs.flatMap((s) => (s ? [`/work/${s}`] : []))])];
}
