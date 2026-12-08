import { SplitLetters } from "@/components/fx/SplitLetters";
import type { Metadata } from "next";
import { PillButton } from "@/components/home/PillButton";
import { ServicesList, type ServiceRow } from "@/components/ServicesList";
import { getServicePhotos, getSettings } from "@/lib/data";
import { visibleServices } from "@/lib/services";

export const metadata: Metadata = {
	title: "Services",
	description: "Weddings, pre-wedding shoots, events, portraits and films.",
};

/**
 * What Mridul offers (the `services` setting, edited in the admin). A
 * service's photo is the one picked for it, else its category's cover; a
 * category with published work adds "See the work". One round trip beyond the
 * layout's (settings are shared with it).
 */
export default async function ServicesPage() {
	const [settings, { photos, categories }] = await Promise.all([getSettings(), getServicePhotos()]);
	const bySlug = new Map(categories.map((c) => [c.slug, c]));
	const rows: ServiceRow[] = visibleServices(settings.services).map((s) => {
		const cat = s.categorySlug ? bySlug.get(s.categorySlug) : undefined;
		return {
			id: s.id,
			name: s.name,
			summary: s.summary,
			includes: s.includes,
			price: s.price,
			photo: (s.mediaId && photos[s.mediaId]) || cat?.cover || null,
			workHref: cat ? `/portfolios/${cat.slug}` : null,
		};
	});

	return (
		<div className="services">
			<header className="services__head">
				<p className="home-kicker">What I shoot</p>
				<h1 className="home-headline">
					<SplitLetters text="Services" />
				</h1>
				<p className="home-lede">
					Every story is different, so every booking is shaped around you. Tap a service to see what&apos;s included; if you have something
					else in mind, just ask.
				</p>
			</header>
			<ServicesList services={rows} />
			<div className="services__cta">
				<p className="home-headline">Have a date in mind?</p>
				<PillButton href="/contact">Get in touch</PillButton>
			</div>
		</div>
	);
}
