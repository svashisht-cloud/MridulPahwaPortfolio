/**
 * Site-wide identity and navigation (fixed in code). Contact details and
 * socials are client-editable and live in the D1 `settings` table: see
 * getSettings() in src/lib/data.
 */
import type { Settings } from "./types";

export const SITE_NAME = "Mridul Pahwa";

/** Under the name in the header. */
export const SITE_TAGLINE = "Event & Wedding Photographer";

/** Site menu, in order. The menu lists the portfolio categories under "/portfolios". */
export const NAV = [
	{ href: "/", label: "Home" },
	{ href: "/portfolios", label: "Portfolios" },
	{ href: "/work", label: "Projects" },
	{ href: "/about", label: "About" },
	{ href: "/contact", label: "Contact" },
] as const;

/** Home hero headline, one entry per line; the first line is in the accent colour. Placeholder copy. */
export const HERO_HEADLINE = ["Moments worth", "remembering."] as const;

/** The moving band under the home hero: the kinds of work Mridul does. Placeholder list. */
export const SERVICES = ["Weddings", "Events", "Pre-wedding", "Portraits", "Couples", "Films"] as const;

/** wa.me link for the WhatsApp setting, or null when no number is set. */
export function whatsappUrl(whatsapp: Settings["whatsapp"], message: string = whatsapp.message): string | null {
	if (!whatsapp.number) return null;
	return `https://wa.me/${whatsapp.number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
