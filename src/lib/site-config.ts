/**
 * Site-wide identity and navigation (fixed in code). Contact details and
 * socials are client-editable and live in the D1 `settings` table: see
 * getSettings() in src/lib/data.
 */
import type { Settings } from "./types";

export const SITE_NAME = "Mridul Pahwa";

/** Left and right halves of the split header nav (name sits in the middle). */
export const NAV_LEFT = [
	{ href: "/", label: "Home" },
	{ href: "/portfolios", label: "Portfolios" },
	{ href: "/work", label: "Projects" },
] as const;

export const NAV_RIGHT = [
	{ href: "/about", label: "About" },
	{ href: "/contact", label: "Contact" },
] as const; // + the Search button

/** wa.me link for the WhatsApp setting, or null when no number is set. */
export function whatsappUrl(whatsapp: Settings["whatsapp"], message: string = whatsapp.message): string | null {
	if (!whatsapp.number) return null;
	return `https://wa.me/${whatsapp.number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
