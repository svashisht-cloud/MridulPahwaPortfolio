/**
 * The ONLY place image URLs are built. Exactly two widths: the admin's browser
 * makes a 1200 and a 2560 copy of every photo at upload, and nothing else exists
 * in storage, so never add a third. Never use next/image.
 */

export const IMAGE_WIDTHS = [1200, 2560] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** Project column: max 1110px wide, full viewport width below 1140px. */
export const IMAGE_SIZES = "(min-width: 1140px) 1110px, 100vw";

/** One half of a portrait pair in the project column (pairs stack below 600px). */
export const PAIR_SIZES = "(min-width: 1140px) 555px, (min-width: 600px) 50vw, 100vw";

/** Full-bleed images (home slides, footer banner). */
export const FULL_BLEED_SIZES = "100vw";

/** Home hero: up to three side-by-side panels from 768px, one full-width panel below. */
export const HERO_SIZES = "(min-width: 768px) 34vw, 100vw";

/** Two-up cover grid (projects, portfolios): half the column from 768px. */
export const GRID_SIZES = "(min-width: 1140px) 555px, (min-width: 768px) 50vw, 100vw";

/**
 * Base URL of the public media domain (e.g. https://media.example.com), which
 * serves the photo bucket directly. Set at launch. Unset = the Worker serves the
 * same files at /media/<width>/<key> (see src/lib/media/serve.ts).
 *
 * Photos are stored pre-sized: the admin's browser makes the 1200 and 2560 copies
 * at upload (src/components/admin/resize.ts), so nothing is resized by Cloudflare.
 */
const MEDIA_BASE = process.env.NEXT_PUBLIC_MEDIA_BASE ?? "";

export function isImageWidth(w: unknown): w is ImageWidth {
	return (IMAGE_WIDTHS as readonly unknown[]).includes(w);
}

/** Where the `width` copy of `key` is stored in the media bucket. */
export function variantKey(key: string, width: ImageWidth): string {
	return `${width}/${key.replace(/^\/+/, "")}`;
}

export function imageUrl(key: string, width: ImageWidth, base: string = MEDIA_BASE): string {
	if (!isImageWidth(width)) {
		throw new Error(`imageUrl: width ${width} is not one of ${IMAGE_WIDTHS.join(", ")}`);
	}
	const path = variantKey(key, width);
	return base ? `${base.replace(/\/+$/, "")}/${path}` : `/media/${path}`;
}

/** `srcset` with exactly our two widths. */
export function buildSrcSet(key: string, base: string = MEDIA_BASE): string {
	return IMAGE_WIDTHS.map((w) => `${imageUrl(key, w, base)} ${w}w`).join(", ");
}

/** The home video's URL (one file, no sizes): `${base}/video/<key>`, or `/media/video/<key>` without a media domain. */
export function videoUrl(key: string, base: string = MEDIA_BASE): string {
	const path = `video/${key.replace(/^\/+/, "")}`;
	return base ? `${base.replace(/\/+$/, "")}/${path}` : `/media/${path}`;
}
