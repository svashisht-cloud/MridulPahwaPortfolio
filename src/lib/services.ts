/**
 * Services: the defaults used until the admin saves its own list (the
 * `services` setting), and small helpers shared by the site and the admin.
 */
import type { ServiceItem, StripWord } from "./types";

const service = (s: Partial<ServiceItem> & Pick<ServiceItem, "id" | "name" | "summary" | "includes">): ServiceItem => ({
	categorySlug: null,
	mediaId: null,
	price: null,
	hidden: false,
	...s,
});

/** Placeholder copy. Shown while no `services` row exists (the live site until Mridul saves his own). */
export const DEFAULT_SERVICES: ServiceItem[] = [
	service({
		id: "weddings",
		name: "Weddings",
		summary: "The whole day, from getting ready to the last dance, told as a story you'll want to pass down.",
		includes: ["Full-day or multi-day coverage", "A planning call and timeline help", "A curated, edited online gallery", "Optional second shooter"],
		categorySlug: "wedding",
	}),
	service({
		id: "pre-wedding",
		name: "Pre-wedding",
		summary: "A relaxed shoot before the big day: a chance to get comfortable in front of the camera, somewhere that means something to you.",
		includes: ["Location scouting together", "Two to three hours of shooting", "Outfit and styling guidance"],
	}),
	service({
		id: "events",
		name: "Events",
		summary: "Birthdays, launches, gatherings and celebrations, covered discreetly so everyone can enjoy the moment.",
		includes: ["Hourly or full-event coverage", "Candids and key moments", "Quick previews for social media"],
	}),
	service({
		id: "portraits",
		name: "Portraits",
		summary: "Personal, family and professional portraits with natural light and a calm, unhurried pace.",
		includes: ["Studio or on-location", "Direction on posing and expression", "Retouched final images"],
		categorySlug: "portrait",
	}),
	service({
		id: "films",
		name: "Films",
		summary: "Cinematic short films and highlight reels that capture the sound and movement of your day.",
		includes: ["Highlight film and full edit", "Licensed music", "Drone footage where allowed"],
	}),
];

export const MAX_SERVICES = 12;

export function visibleServices(services: ServiceItem[]): ServiceItem[] {
	return services.filter((s) => !s.hidden);
}

/** Marquee items: one link per visible service. */
export function serviceLinks(services: ServiceItem[]): { label: string; href: string }[] {
	return visibleServices(services).map((s) => ({ label: s.name, href: `/services#${s.id}` }));
}

/**
 * The home band's words: the `strip` setting (a word linked to a service goes
 * to it on /services, if that service is still shown), else one per visible service.
 */
export function stripLinks(strip: StripWord[] | null, services: ServiceItem[]): { label: string; href?: string }[] {
	if (!strip) return serviceLinks(services);
	const shown = new Set(visibleServices(services).map((s) => s.id));
	return strip.map((w) => ({ label: w.text, href: w.serviceId && shown.has(w.serviceId) ? `/services#${w.serviceId}` : undefined }));
}
