/**
 * The ONLY place image URLs are built. Never add a third width: every unique
 * width counts against Cloudflare's 5,000 free resizes/month. Never use next/image.
 */

export const IMAGE_WIDTHS = [1200, 2560] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** Project column: max 1110px wide, full viewport width below 1140px. */
export const IMAGE_SIZES = "(min-width: 1140px) 1110px, 100vw";

/** One half of a portrait pair in the project column (pairs stack below 600px). */
export const PAIR_SIZES = "(min-width: 1140px) 555px, (min-width: 600px) 50vw, 100vw";

/** Full-bleed images (home slides, footer banner). */
export const FULL_BLEED_SIZES = "100vw";

/** Two-up cover grid (projects, portfolios): half the column from 768px. */
export const GRID_SIZES = "(min-width: 1140px) 555px, (min-width: 768px) 50vw, 100vw";

/**
 * Base URL of the R2 custom domain (e.g. https://media.example.com).
 * Unset = local sample mode, which serves pre-generated files from
 * public/sample/<width>/ (see scripts/prepare-samples.sh).
 */
const MEDIA_BASE = process.env.NEXT_PUBLIC_MEDIA_BASE ?? "";

export function imageUrl(key: string, width: ImageWidth, base: string = MEDIA_BASE): string {
	if (!IMAGE_WIDTHS.includes(width)) {
		throw new Error(`imageUrl: width ${width} is not one of ${IMAGE_WIDTHS.join(", ")}`);
	}
	const cleanKey = key.replace(/^\/+/, "");
	if (base) {
		return `${base.replace(/\/+$/, "")}/cdn-cgi/image/width=${width},quality=85,format=auto/${cleanKey}`;
	}
	const file = cleanKey.split("/").pop();
	return `/sample/${width}/${file}`;
}

/** `srcset` with exactly our two widths. */
export function buildSrcSet(key: string, base: string = MEDIA_BASE): string {
	return IMAGE_WIDTHS.map((w) => `${imageUrl(key, w, base)} ${w}w`).join(", ");
}
