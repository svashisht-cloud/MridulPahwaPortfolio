import Link from "next/link";
import { HERO_SIZES } from "@/lib/images";
import { HERO_HEADLINE } from "@/lib/site-config";
import type { HeroPanel, HeroTextSize } from "@/lib/types";
import { SplitLetters } from "./fx/SplitLetters";
import { MediaImage } from "./MediaImage";
import { ScrollCue } from "./ScrollCue";

/**
 * Home hero: up to three photos side by side (one per leading featured
 * project) under a large headline. Below 768px the photos share one panel and
 * crossfade (pure CSS). The headline size (`data-text`) is chosen in the admin.
 * Panels come in display order (see queryHome).
 */
export function HomeHero({ panels, textSize = "medium" }: { panels: HeroPanel[]; textSize?: HeroTextSize }) {
	if (panels.length === 0) return null;
	return (
		<section className="home-hero" data-count={panels.length} data-text={textSize}>
			<div className="home-hero__panels">
				{panels.map(({ project, image }, i) => (
					<Link
						key={image.id}
						href={`/work/${project.slug}`}
						className="home-hero__panel"
						style={{ "--i": i } as React.CSSProperties}
						aria-label={project.title}
						tabIndex={-1}
					>
						<MediaImage media={image} sizes={HERO_SIZES} className="home-hero__img" priority={i === 0} alt="" />
					</Link>
				))}
			</div>
			<div className="home-hero__scrim" aria-hidden="true" />
			<h1 className="home-hero__headline">
				{HERO_HEADLINE.map((line, i) => (
					<span key={line} className={i === 0 ? "home-hero__accent" : undefined}>
						<SplitLetters text={line} />
					</span>
				))}
			</h1>
			<ScrollCue target="#what-i-do" />
		</section>
	);
}
