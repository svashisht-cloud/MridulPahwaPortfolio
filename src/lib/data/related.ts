/** Related projects: the next `count` published projects after this one in sort order, wrapping around. */
export interface RelatedEntry {
	id: string;
	slug: string;
	title: string;
}

export function pickRelated<T extends { slug: string }>(ordered: T[], slug: string, count = 3): T[] {
	const i = ordered.findIndex((p) => p.slug === slug);
	if (i === -1) return ordered.slice(0, count);
	return [...ordered.slice(i + 1), ...ordered.slice(0, i)].slice(0, count);
}
