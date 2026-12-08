import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import { GRID_SIZES } from "@/lib/images";
import { HOME_FEATURED } from "@/lib/site-config";
import type { ProjectCard } from "@/lib/types";
import { SplitLetters } from "@/components/fx/SplitLetters";
import { PillButton } from "./PillButton";

/**
 * Featured projects: two-up cards, the right column set lower. Each photo
 * sits on an offset accent block, with the client (or category) and title over
 * its lower part; on hover a brushed copy of the title tilts in at the corner.
 */
export function FeaturedProjects({ projects }: { projects: ProjectCard[] }) {
	const cards = projects.filter((p) => p.cover).slice(0, HOME_FEATURED.max);
	return (
		<div className="featured">
			<h2 className="featured__heading reveal">
				<SplitLetters text={HOME_FEATURED.heading} />
			</h2>
			<p className="featured__lede reveal">{HOME_FEATURED.lede}</p>
			<ul className="featured__grid">
				{cards.map((p) => {
					const meta = p.client ?? p.category?.name ?? null;
					return (
						<li key={p.id} className="feat-card reveal">
							<Link href={`/work/${p.slug}`} className="feat-card__link" data-cursor="view">
								<span className="feat-card__frame" aria-hidden="true" />
								<span className="feat-card__media">
									<MediaImage media={p.cover!} sizes={GRID_SIZES} className="feat-card__img" alt="" />
									<span className="feat-card__scrim" aria-hidden="true" />
								</span>
								<span className="feat-card__text">
									{meta && <span className="feat-card__meta">{meta}</span>}
									<span className="feat-card__title">{p.title}</span>
								</span>
								<span className="feat-card__brush" aria-hidden="true">
									{p.title}
								</span>
							</Link>
						</li>
					);
				})}
			</ul>
			<div className="featured__more reveal">
				<PillButton href={HOME_FEATURED.cta.href} tone="accent">
					{HOME_FEATURED.cta.label}
				</PillButton>
			</div>
		</div>
	);
}
