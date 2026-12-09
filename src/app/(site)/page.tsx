import { HomeHero } from "@/components/HomeHero";
import { Marquee } from "@/components/Marquee";
import { AboutTeaser } from "@/components/home/AboutTeaser";
import { FeaturedProjects } from "@/components/home/FeaturedProjects";
import { HomeCta } from "@/components/home/HomeCta";
import { HomeIntro } from "@/components/home/HomeIntro";
import { HomeReviews } from "@/components/home/HomeReviews";
import { HomeStrip } from "@/components/home/HomeStrip";
import { HomeVideo } from "@/components/home/HomeVideo";
import { PartnerSection } from "@/components/home/PartnerSection";
import { StackHeights } from "@/components/home/StackHeights";
import { StackSnap } from "@/components/home/StackSnap";
import { STACK_SCRIPT, StackSection } from "@/components/home/StackSection";
import { getHome, getSettings } from "@/lib/data";
import { stripLinks } from "@/lib/services";

/**
 * Home, as a pitch: hero, the video (when one is set), then "what I do" (with the services marquee on
 * top), featured projects, a film strip to drag through, partner up, kind words (reviews and "trusted by"), "it's me" and the closing call to
 * action. The sections are a card stack: each slides up over the one before
 * while that one drifts up and dims (`.stack` in globals.css).
 */
export default async function HomePage() {
	// getSettings() shares the layout's chrome query: no extra round trip.
	const [{ slides, hero, strip, reviews }, settings] = await Promise.all([getHome(), getSettings()]);
	// Layers are numbered in page order (their scroll timelines depend on it).
	let n = 0;
	const words = stripLinks(settings.strip, settings.services);
	const marquee = words.length > 0 && <Marquee id="what-i-shoot" items={words} label="What I shoot" />;

	return (
		<div className="stack">
			<StackHeights />
			<StackSnap />
			<StackSection index={++n} tone="hero">
				<HomeHero panels={hero} headline={settings.heroHeadline} textSize={settings.heroText} />
			</StackSection>
			{settings.homeVideo?.enabled && (
				<StackSection index={++n} tone="hero" aria-label={settings.homeVideo.heading.replace(/\*/g, "") || settings.homeVideo.caption || "Showreel"}>
					<HomeVideo video={settings.homeVideo} />
				</StackSection>
			)}
			<StackSection index={++n} tone="paper" aria-label="What I do" id="what-i-do">
				<HomeIntro />
				{/* With nothing featured, the services band stays under the intro. */}
				{slides.length === 0 && marquee}
			</StackSection>
			{slides.length > 0 && (
				<StackSection index={++n} tone="alt" aria-label="Featured projects">
					{/* At the top of Featured: it slides in with the section, so nothing covers it. */}
					{marquee}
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
			{(reviews.length > 0 || settings.trusted.items.length > 0) && (
				<StackSection index={++n} tone="paper" aria-label="Kind words">
					<HomeReviews reviews={reviews} trusted={settings.trusted} />
				</StackSection>
			)}
			<StackSection index={++n} tone="alt" aria-label="About me">
				<AboutTeaser photo={settings.aboutPhoto} />
			</StackSection>
			<StackSection index={++n} tone="terracotta" aria-label="Get in touch">
				<HomeCta />
			</StackSection>
			<script dangerouslySetInnerHTML={{ __html: STACK_SCRIPT }} />
		</div>
	);
}
