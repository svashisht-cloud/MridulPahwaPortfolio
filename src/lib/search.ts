import type { SearchEntry } from "./projects";

const norm = (s: string) =>
	s
		.toLowerCase()
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "");

/**
 * Every whitespace-separated term must appear in the title, category or
 * description. Title matches rank first. Empty query = no results.
 */
export function searchProjects(index: SearchEntry[], query: string, limit = 8): SearchEntry[] {
	const terms = norm(query).split(/\s+/).filter(Boolean);
	if (terms.length === 0) return [];
	const scored: { entry: SearchEntry; score: number }[] = [];
	for (const entry of index) {
		const title = norm(entry.title);
		const hay = `${title} ${norm(entry.category ?? "")} ${norm(entry.description ?? "")}`;
		if (!terms.every((t) => hay.includes(t))) continue;
		const score = terms.reduce((s, t) => s + (title.includes(t) ? 2 : 1), 0);
		scored.push({ entry, score });
	}
	return scored
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map((s) => s.entry);
}
