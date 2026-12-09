import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import { CountUp } from "@/components/fx/CountUp";
import { PolaroidPile } from "@/components/fx/PolaroidPile";
import { BrushText } from "@/components/home/BrushText";
import { HomeCta } from "@/components/home/HomeCta";
import { PillButton } from "@/components/home/PillButton";
import { MediaImage } from "@/components/MediaImage";
import { getSettings, listProjects } from "@/lib/data";
import { aboutPhoto } from "@/lib/site-config";

export const metadata: Metadata = shareMetadata({ title: "About", description: "Meet Mridul Pahwa: the story, the way he works, and a few favourite moments.", path: "/about" });

/**
 * About: Mridul's photo and story, quick facts that count up, how he works,
 * a pile of polaroids to play with, then the call to action. The words are
 * the `about` setting (edited in the admin); the polaroids are project covers.
 * One round trip beyond the layout's.
 */
export default async function AboutPage() {
	const [{ about, calendlyUrl, aboutPhoto: chosenPhoto }, projects] = await Promise.all([getSettings(), listProjects()]);
	const photo = aboutPhoto(chosenPhoto);
	const polaroids = projects
		.filter((p) => p.cover)
		.slice(0, 6)
		.map((p) => ({
			href: `/work/${p.slug}`,
			caption: p.title,
			media: p.cover!,
		}));

	return (
		<div className="about">
			<section className="about-hero">
				<div className="about-hero__photo" style={{ "--focus": photo.focus } as React.CSSProperties}>
					<MediaImage media={photo.media} sizes="(min-width: 900px) 45vw, 100vw" className="about-hero__img" priority />
				</div>
				<div className="about-hero__text">
					<p className="home-kicker">About</p>
					<h1 className="home-headline about-hero__heading">
						<BrushText text={about.heading} />
					</h1>
					{about.body.map((p, i) => (
						<p key={i} className="about-hero__body">
							{p}
						</p>
					))}
					<div className="about-hero__actions">
						<PillButton href="/contact">Work with me</PillButton>
						{calendlyUrl && (
							<a href={calendlyUrl} target="_blank" rel="noreferrer" className="about-link">
								Book a 20-min call ↗
							</a>
						)}
					</div>
				</div>
			</section>

			{about.facts.length > 0 && (
				<section className="about-facts" aria-label="Quick facts">
					<dl className="about-facts__list">
						{about.facts.map((f) => (
							<div key={f.label} className="about-fact">
								<dt className="about-fact__label">{f.label}</dt>
								<dd className="about-fact__value">
									<CountUp value={f.value} />
								</dd>
							</div>
						))}
					</dl>
				</section>
			)}

			{about.steps.length > 0 && (
				<section className="about-steps">
					<h2 className="about-section-title">
						<BrushText text="How I *work*" />
					</h2>
					<ol className="about-steps__list">
						{about.steps.map((s, i) => (
							<li key={s.title} className="about-step reveal">
								<span className="about-step__num">{String(i + 1).padStart(2, "0")}</span>
								<h3 className="about-step__title">{s.title}</h3>
								<p className="about-step__text">{s.text}</p>
							</li>
						))}
					</ol>
				</section>
			)}

			{polaroids.length > 0 && (
				<section className="about-pile">
					<h2 className="about-section-title">
						<BrushText text="A few *favourites*" />
					</h2>
					<PolaroidPile items={polaroids} />
				</section>
			)}

			<div className="about-cta">
				<HomeCta />
			</div>
		</div>
	);
}
