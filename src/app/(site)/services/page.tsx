import { SplitLetters } from "@/components/fx/SplitLetters";
import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import { BrushText } from "@/components/home/BrushText";
import { PillButton } from "@/components/home/PillButton";
import { ServicesFan } from "@/components/ServicesFan";
import { ServicesList, type ServiceRow } from "@/components/ServicesList";
import { getServicePhotos, getSettings } from "@/lib/data";
import { visibleServices } from "@/lib/services";
import { SERVICES_FAQ, SERVICES_STEPS } from "@/lib/site-config";

export const metadata: Metadata = shareMetadata({
	title: "Services",
	description: "Weddings, pre-wedding shoots, events, portraits and films: what's included and how booking works.",
	path: "/services",
});

/**
 * What Mridul offers (the `services` setting, edited in the admin). A
 * service's photo is the one picked for it, else its category's cover; a
 * category with published work adds "See the work". One round trip beyond the
 * layout's (settings are shared with it).
 */
export default async function ServicesPage() {
	const [settings, { photos, categories }] = await Promise.all([getSettings(), getServicePhotos()]);
	const bySlug = new Map(categories.map((c) => [c.slug, c]));
	const services = visibleServices(settings.services);
	const own = services.map((s) => (s.mediaId && photos[s.mediaId]) || (s.categorySlug && bySlug.get(s.categorySlug)?.cover) || null);
	// The admin requires a photo per service, but one can still go missing (deleted, or its
	// project unpublished). Then borrow a category cover not already shown, so the panel is never empty.
	const used = new Set(own.flatMap((p) => (p ? [p.id] : [])));
	const spare = categories.flatMap((c) => (c.cover && !used.has(c.cover.id) ? [c.cover] : []));
	const anyCover = categories.find((c) => c.cover)?.cover ?? null;
	let next = 0;
	const rows: ServiceRow[] = services.map((s, i) => {
		const cat = s.categorySlug ? bySlug.get(s.categorySlug) : undefined;
		return {
			id: s.id,
			name: s.name,
			summary: s.summary,
			includes: s.includes,
			price: s.price,
			photo: own[i] ?? spare[next++ % Math.max(1, spare.length)] ?? anyCover,
			workHref: cat ? `/portfolios/${cat.slug}` : null,
		};
	});

	return (
		<div className="services">
			<header className="services__head">
				<p className="home-kicker">What I shoot</p>
				<h1 className="page-title">
					<SplitLetters text="Services" />
				</h1>
				<p className="home-lede">
					Every story is different, so every booking is shaped around you. Tap a service to see what&apos;s included; if you have something
					else in mind, just ask.
				</p>
				<ServicesFan items={rows.flatMap((r) => (r.photo ? [{ id: r.id, name: r.name, photo: r.photo }] : [])).slice(0, 5)} />
			</header>
			<ServicesList services={rows} />

			<section className="about-steps svc-steps" aria-labelledby="svc-steps-title">
				<h2 id="svc-steps-title" className="about-section-title">
					<BrushText text="How *booking* works" />
				</h2>
				<ol className="about-steps__list">
					{SERVICES_STEPS.map((step, i) => (
						<li key={step.title} className="about-step reveal">
							<span className="about-step__num">{String(i + 1).padStart(2, "0")}</span>
							<h3 className="about-step__title">{step.title}</h3>
							<p className="about-step__text">{step.text}</p>
						</li>
					))}
				</ol>
			</section>

			<section className="svc-faq" aria-labelledby="svc-faq-title">
				<h2 id="svc-faq-title" className="about-section-title">
					<BrushText text="Good to *know*" />
				</h2>
				<div className="svc-faq__list">
					{SERVICES_FAQ.map((f) => (
						<details key={f.q} className="svc-faq__item">
							<summary>
								{f.q}
								<span className="svc__icon" aria-hidden="true" />
							</summary>
							<p>{f.a}</p>
						</details>
					))}
				</div>
			</section>
			<div className="services__cta">
				<p className="home-headline">Have a date in mind?</p>
				<PillButton href="/contact">Get in touch</PillButton>
			</div>
		</div>
	);
}
