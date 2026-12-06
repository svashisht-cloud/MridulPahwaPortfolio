import Link from "next/link";
import { GRID_SIZES } from "@/lib/images";
import type { ProjectCard } from "@/lib/types";
import { MediaImage } from "./MediaImage";

/** Two-up grid of project covers with uppercase titles. */
export function ProjectGrid({ projects, priorityCount = 2 }: { projects: ProjectCard[]; priorityCount?: number }) {
	return (
		<ul className="cover-grid">
			{projects.map((p, i) => {
				return (
					<li key={p.id}>
						<Link href={`/work/${p.slug}`} className="cover-card">
							<div className="cover-card__media">
								{p.cover && <MediaImage media={p.cover} sizes={GRID_SIZES} className="cover-card__img" priority={i < priorityCount} alt="" />}
							</div>
							<span className="cover-card__title">{p.title}</span>
							{p.category && <span className="cover-card__meta">{p.category.name}</span>}
						</Link>
					</li>
				);
			})}
		</ul>
	);
}
