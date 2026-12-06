import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import { ScrollCue } from "@/components/ScrollCue";
import { FULL_BLEED_SIZES } from "@/lib/images";
import { getHomeSlides } from "@/lib/data";

/**
 * Home: one full-screen slide per featured project (its cover), in home order. Slides are
 * sticky, so each one slides up over the previous as you scroll.
 */
export default async function HomePage() {
	const slides = (await getHomeSlides()).map((p) => ({ project: p, cover: p.cover }));

	return (
		<div className="home-slides">
			{slides.map(({ project, cover }, i) => (
				<section key={project.id} id={`slide-${i}`} className="home-slide" aria-label={project.title}>
					<MediaImage media={cover!} sizes={FULL_BLEED_SIZES} className="home-slide__img" priority={i === 0} alt="" />
					<div className="home-slide__scrim" aria-hidden="true" />
					<h2 className="home-slide__title">
						<Link href={`/work/${project.slug}`}>
							<span aria-hidden="true">- </span>
							{project.title}
							<span aria-hidden="true"> -</span>
						</Link>
					</h2>
					{i === 0 && slides.length > 1 && <ScrollCue target="#slide-1" />}
				</section>
			))}
		</div>
	);
}
