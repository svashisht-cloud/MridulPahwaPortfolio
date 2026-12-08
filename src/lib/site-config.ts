/**
 * Site-wide identity and navigation (fixed in code). Contact details and
 * socials are client-editable and live in the D1 `settings` table: see
 * getSettings() in src/lib/data.
 */
import type { ImageMedia, Settings } from "./types";

export const SITE_NAME = "Mridul Pahwa";

/** Under the name in the header. */
export const SITE_TAGLINE = "Event & Wedding Photographer";

/** Site menu, in order. The menu lists the portfolio categories under "/portfolios". */
export const NAV = [
	{ href: "/", label: "Home" },
	{ href: "/portfolios", label: "Portfolios" },
	{ href: "/services", label: "Services" },
	{ href: "/work", label: "Projects" },
	{ href: "/about", label: "About" },
	{ href: "/contact", label: "Contact" },
] as const;

/** Home hero headline, one entry per line; the first line is in the accent colour. Placeholder copy. */
export const HERO_HEADLINE = ["Timeless visuals for", "extraordinary moments."] as const;


/**
 * Home page copy (placeholder). In headlines, `*word*` marks the hand-brushed
 * accent word (see BrushText).
 */
export const HOME_INTRO = {
	kicker: "Weddings, events & films // Available worldwide",
	headline: "Photographs that let you *relive* the day, not just remember it.",
	body: "I photograph weddings, celebrations and the people at the heart of them. Quietly, honestly and with an eye for the in-between moments: the nervous laugh before the vows, the grandparents on the dance floor, the light at the end of the evening. You get images that feel the way the day felt, delivered with care.",
	cta: { label: "See how", href: "/services" },
} as const;

export const HOME_FEATURED = {
	heading: "Featured projects",
	lede: "A handful of recent stories, from quiet wedding mornings to loud nights under stage lights. Every one is shot the same way: stay close, stay unobtrusive, and keep the moments that make the day yours. Open one to see the full set.",
	cta: { label: "View all projects", href: "/work" },
	/** How many featured projects the home page shows. */
	max: 4,
} as const;

export const HOME_PARTNER = {
	kicker: "Soon to be friends.",
	headline: "A shoot so *easy* you'll forget the camera is there.",
	body: "Every project starts with a conversation: what matters to you, who must be in the frame, and how you want it to feel. I plan the timeline with you, guide you gently on the day, and stay out of the way when the real moments happen. You don't just hire a photographer; you get a calm, creative partner who cares about your story as much as you do.",
	cta: { label: "Let's partner up", href: "/contact" },
} as const;

/** The film strip between featured projects and the partner pitch. `*word*` is brushed. */
export const HOME_STRIP = {
	kicker: "Contact sheet",
	headline: "Straight off the *reel*",
	hint: "Drag, swipe or scroll sideways",
} as const;

export const HOME_ME = {
	greeting: "Hey!",
	headline: "It's me.",
	body: "I'm Mridul, a photographer and filmmaker who fell in love with the way a single frame can hold a whole feeling. I bring a calm presence, a clear eye and a lot of patience to every shoot, and I care about building real, lasting relationships with the people I photograph.",
	cta: { label: "About me", href: "/about" },
} as const;

/** The animated closing band. The last word cycles through `words`, ending on the last one. */
export const HOME_CTA = {
	lead: "Ready for your next",
	words: ["wedding", "event", "shoot", "film", "project"],
	cta: { label: "Let's talk", href: "/contact" },
} as const;

/** Mridul's portrait for the home "It's me" section. Both web copies are in MEDIA_BUCKET (see scripts/upload-samples.mts). */
export const MRIDUL_PHOTO: ImageMedia = {
	id: "site-mridul",
	projectId: "site",
	kind: "image",
	r2Key: "photos/site/mridul.jpg",
	width: 1147,
	height: 772,
	blurData: null,
	alt: "Mridul Pahwa, in profile against autumn leaves",
	layout: "auto",
	sortOrder: 0,
	createdAt: "2026-12-07T00:00:00Z",
};

/** wa.me link for the WhatsApp setting, or null when no number is set. */
export function whatsappUrl(whatsapp: Settings["whatsapp"], message: string = whatsapp.message): string | null {
	if (!whatsapp.number) return null;
	return `https://wa.me/${whatsapp.number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
