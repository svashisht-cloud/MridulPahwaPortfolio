import Link from "next/link";
import { GRID_SIZES } from "@/lib/images";
import { getCover } from "@/lib/projects";
import type { ProjectWithMedia } from "@/lib/types";
import { MediaImage } from "./MediaImage";

/** Two-up grid of project covers with uppercase titles. */
export function ProjectGrid({ projects, priorityCount = 2 }: { projects: ProjectWithMedia[]; priorityCount?: number }) {
	return (
		<ul className="cover-grid">
			{projects.map((p, i) => {
				const cover = getCover(p);
				return (
					<li key={p.id}>
						<Link href={`/work/${p.slug}`} className="cover-card">
							<div className="cover-card__media">
								{cover && <MediaImage media={cover} sizes={GRID_SIZES} className="cover-card__img" priority={i < priorityCount} alt="" />}
							</div>
							<span className="cover-card__title">{p.title}</span>
							{p.category && <span className="cover-card__meta">{p.category}</span>}
						</Link>
					</li>
				);
			})}
		</ul>
	);
}
