/**
 * Link previews: what WhatsApp, iMessage, Instagram, Facebook, LinkedIn and X
 * show when a page's link is pasted. Every page builds its metadata here, since
 * Next replaces a parent's whole `openGraph` object when a page sets its own.
 * Image URLs are made absolute by `metadataBase` (SITE_URL, root layout).
 */
import type { Metadata } from "next";
import { imageUrl } from "./images";
import { SITE_NAME } from "./site-config";
import type { ImageMedia } from "./types";

/** The site's default description (search results and link previews). */
export const SITE_DESCRIPTION =
	"Wedding, event and portrait photography and film by Mridul Pahwa. See the work, check dates and book a free call.";

/** The default preview card: the home hero's photos with the name (public/og.jpg, 1200×630, under 300 KB for WhatsApp). */
export const SHARE_IMAGE = {
	url: "/og.jpg",
	width: 1200,
	height: 630,
	type: "image/jpeg",
	alt: `${SITE_NAME}: event and wedding photographer`,
};

interface ShareInput {
	/** The page's own title; the tab adds " | Mridul Pahwa" (root template) and the preview shows it in full. Omit on home. */
	title?: string;
	description?: string;
	/** The page's path, e.g. "/contact": the preview's link (og:url). */
	path: string;
	/** A page photo instead of the default card (e.g. a project's cover). */
	image?: { url: string; width?: number; height?: number; alt?: string };
}

export function shareMetadata({ title, description = SITE_DESCRIPTION, path, image }: ShareInput): Metadata {
	const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: Photography & Film`;
	const images = [image ?? SHARE_IMAGE];
	return {
		...(title && { title }),
		description,
		openGraph: {
			type: "website",
			siteName: SITE_NAME,
			locale: "en_IN",
			url: path,
			title: fullTitle,
			description,
			images,
		},
		twitter: { card: "summary_large_image", title: fullTitle, description, images },
	};
}

/** A stored photo as a preview image: its 1200 copy (never upscaled, so narrower originals keep their size). */
export function photoShareImage(media: Pick<ImageMedia, "r2Key" | "width" | "height" | "alt">, fallbackAlt = "") {
	const width = Math.min(1200, media.width);
	return { url: imageUrl(media.r2Key, 1200), width, height: Math.round((width * media.height) / media.width), alt: media.alt || fallbackAlt };
}
