/**
 * Site-wide identity, navigation and contact details. Values marked PLACEHOLDER
 * must be replaced before launch (later these move to the D1 `settings` table).
 */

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

export const CONTACT = {
	/** PLACEHOLDER. Digits only, with country code, no "+" (wa.me format). */
	whatsappNumber: "910000000000",
	whatsappMessage: "Hi Mridul, I found your portfolio and would like to talk about a shoot.",
	/** PLACEHOLDER. Calendly booking page. */
	calendlyUrl: "https://calendly.com/your-handle/intro-call",
	/** PLACEHOLDER. Public email shown on the site. */
	email: "hello@example.com",
} as const;

/** PLACEHOLDER social links (footer). */
export const SOCIALS = [
	{ label: "Instagram", href: "https://instagram.com/" },
	{ label: "YouTube", href: "https://youtube.com/" },
] as const;

export function whatsappUrl(message: string = CONTACT.whatsappMessage): string {
	return `https://wa.me/${CONTACT.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
