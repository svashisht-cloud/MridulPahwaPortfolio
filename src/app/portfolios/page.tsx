import type { Metadata } from "next";
import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import { GRID_SIZES } from "@/lib/images";
import { getCategories, getCover } from "@/lib/projects";

export const metadata: Metadata = { title: "Portfolios" };

/** One card per category; each opens a static /portfolios/[category] page. */
export default function PortfoliosPage() {
	const categories = getCategories();
	return (
		<div className="page-column">
			<h1 className="page-title">Portfolios</h1>
			<ul className="cover-grid">
				{categories.map((c, i) => {
					const cover = getCover(c.projects[0]);
					return (
						<li key={c.slug}>
							<Link href={`/portfolios/${c.slug}`} className="cover-card">
								<div className="cover-card__media">
									{cover && <MediaImage media={cover} sizes={GRID_SIZES} className="cover-card__img" priority={i < 2} alt="" />}
								</div>
								<span className="cover-card__title">{c.label}</span>
								<span className="cover-card__meta">
									{c.projects.length} {c.projects.length === 1 ? "project" : "projects"}
								</span>
							</Link>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
