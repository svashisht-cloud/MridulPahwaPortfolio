import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import { GRID_SIZES } from "@/lib/images";
import { listCategories } from "@/lib/data";

export const metadata: Metadata = shareMetadata({ title: "Portfolios", description: "Weddings, events, portraits and more: browse the work by kind.", path: "/portfolios" });

/** One card per category with published work; each opens /portfolios/[category]. */
export default async function PortfoliosPage() {
	const categories = await listCategories();
	return (
		<div className="page-column">
			<h1 className="page-title">Portfolios</h1>
			<ul className="cover-grid">
				{categories.map((c, i) => {
					return (
						<li key={c.slug}>
							<Link href={`/portfolios/${c.slug}`} className="cover-card">
								<div className="cover-card__media">
									{c.cover && <MediaImage media={c.cover} sizes={GRID_SIZES} className="cover-card__img" priority={i < 2} alt="" />}
								</div>
								<span className="cover-card__title">{c.name}</span>
								<span className="cover-card__meta">
									{c.projectCount} {c.projectCount === 1 ? "project" : "projects"}
								</span>
							</Link>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
