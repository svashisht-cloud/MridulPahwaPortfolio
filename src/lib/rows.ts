/**
 * Project-page row grouping. Portrait photos are shown two to a row (same
 * height, no crop); everything else gets its own row.
 *
 * A portrait pairs with the next portrait in stored order. If that one isn't
 * directly after it, it is pulled up beside it, as long as it's within
 * `maxLookahead` items. That is the only reordering: everything else keeps
 * its stored order. A portrait with no partner in reach stays single.
 *
 * A photo with `layout: 'full'` (set per photo in D1) never pairs: it keeps a
 * full-width row of its own.
 */
import type { ImageMedia, Media } from "./types";

export type MediaRow = { kind: "single"; item: Media } | { kind: "pair"; items: [ImageMedia, ImageMedia] };

export interface RowOptions {
	/** Turn pairing off entirely (every item on its own row). */
	enabled: boolean;
	/** A photo is "portrait" when width / height is at or below this. */
	portraitMaxRatio: number;
	/** How many items ahead to look for a partner (1 = neighbours only). */
	maxLookahead: number;
}

export const aspectRatio = (m: ImageMedia) => m.width / m.height;

function isPairable(m: Media, maxRatio: number): m is ImageMedia {
	return m.kind === "image" && m.layout !== "full" && m.width > 0 && m.height > 0 && aspectRatio(m) <= maxRatio;
}

export function groupMediaRows(media: Media[], { enabled, portraitMaxRatio, maxLookahead }: RowOptions): MediaRow[] {
	const rows: MediaRow[] = [];
	const used = new Set<number>(); // indexes already placed (pulled up into an earlier pair)

	for (let i = 0; i < media.length; i++) {
		if (used.has(i)) continue;
		const a = media[i];

		if (enabled && isPairable(a, portraitMaxRatio)) {
			let partner = -1;
			for (let j = i + 1; j < media.length && j <= i + maxLookahead; j++) {
				if (!used.has(j) && isPairable(media[j], portraitMaxRatio)) {
					partner = j;
					break;
				}
			}
			if (partner !== -1) {
				used.add(partner);
				rows.push({ kind: "pair", items: [a, media[partner] as ImageMedia] });
				continue;
			}
		}
		rows.push({ kind: "single", item: a });
	}
	return rows;
}
