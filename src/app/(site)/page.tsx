import { HomeHero } from "@/components/HomeHero";
import { Marquee } from "@/components/Marquee";
import { AboutTeaser } from "@/components/home/AboutTeaser";
import { FeaturedProjects } from "@/components/home/FeaturedProjects";
import { HomeCta } from "@/components/home/HomeCta";
import { HomeIntro } from "@/components/home/HomeIntro";
import { HomeStrip } from "@/components/home/HomeStrip";
import { PartnerSection } from "@/components/home/PartnerSection";
import { StackHeights } from "@/components/home/StackHeights";
import { STACK_SCRIPT, StackSection } from "@/components/home/StackSection";
import { getHome, getSettings } from "@/lib/data";
import { serviceLinks } from "@/lib/services";

/**
 * Home, as a pitch: hero, then "what I do" (with the services marquee on
 * top), featured projects, a film strip to drag through, partner up, "it's me" and the closing call to
 * action. The sections are a card stack: each slides up over the one before
 * while that one drifts up and dims (`.stack` in globals.css).
 */
export default async function HomePage() {
	// getSettings() shares the layout's chrome query: no extra round trip.
	const [{ slides, hero, strip }, settings] = await Promise.all([getHome(), getSettings()]);
	// Layers are numbered in page order (their scroll timelines depend on it).
	let n = 0;

	return (
		<div className="stack">
			<StackHeights />
			<StackSection index={++n} tone="hero">
				<HomeHero panels={hero} />
			</StackSection>
			<StackSection index={++n} tone="paper" aria-label="What I do">
				<Marquee id="what-i-shoot" items={serviceLinks(settings.services)} label="What I shoot" />
				<HomeIntro />
			</StackSection>
			{slides.length > 0 && (
				<StackSection index={++n} tone="alt" aria-label="Featured projects">
					<FeaturedProjects projects={slides} />
				</StackSection>
			)}
			{strip.length > 2 && (
				<StackSection index={++n} tone="paper" aria-label="Film strip">
					<HomeStrip frames={strip} />
				</StackSection>
			)}
			<StackSection index={++n} tone="sunset" aria-label="Work together">
				<PartnerSection />
			</StackSection>
			<StackSection index={++n} tone="alt" aria-label="About me">
				<AboutTeaser />
			</StackSection>
			<StackSection index={++n} tone="terracotta" aria-label="Get in touch">
				<HomeCta />
			</StackSection>
			<script dangerouslySetInnerHTML={{ __html: STACK_SCRIPT }} />
		</div>
	);
}
