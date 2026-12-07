import Link from "next/link";
import { HomeHero } from "@/components/HomeHero";
import { Marquee } from "@/components/Marquee";
import { MediaImage } from "@/components/MediaImage";
import { FULL_BLEED_SIZES } from "@/lib/images";
import { getHome } from "@/lib/data";
import { SERVICES } from "@/lib/site-config";

/**
 * Home: the hero (2–3 photos side by side), the "what I shoot" band, then one
 * full-screen slide per featured project (its cover), in home order. Slides are
 * sticky, so each one slides up over the previous as you scroll.
 */
export default async function HomePage() {
	const { slides, hero } = await getHome();

	return (
		<>
			<HomeHero panels={hero} />
			<Marquee id="what-i-shoot" items={SERVICES} label="What I shoot" />
			<div className="home-slides">
				{slides.map((project) => (
					<section key={project.id} className="home-slide" aria-label={project.title}>
						<MediaImage media={project.cover!} sizes={FULL_BLEED_SIZES} className="home-slide__img" alt="" />
						<div className="home-slide__scrim" aria-hidden="true" />
						<h2 className="home-slide__title">
							<Link href={`/work/${project.slug}`}>
								<span aria-hidden="true">- </span>
								{project.title}
								<span aria-hidden="true"> -</span>
							</Link>
						</h2>
					</section>
				))}
			</div>
		</>
	);
}
