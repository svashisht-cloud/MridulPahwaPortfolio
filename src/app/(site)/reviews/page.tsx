import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import { ReviewCard, Stars, reviewByline } from "@/components/ReviewQuote";
import { BrushText } from "@/components/home/BrushText";
import { HomeCta } from "@/components/home/HomeCta";
import { PillButton } from "@/components/home/PillButton";
import { listReviews } from "@/lib/data";
import type { Review } from "@/lib/types";

export const metadata: Metadata = shareMetadata({
	title: "Kind words",
	description: "What couples, families and brands say about working with Mridul.",
	path: "/reviews",
});

/** The average shows only with enough reviews to mean something. */
const AVERAGE_FROM = 3;

/** The top review, large, over its project's photo (or on a plain panel without one). */
function Spotlight({ review: r }: { review: Review }) {
	const meta = reviewByline(r);
	const cover = r.project?.cover;
	return (
		<figure className="rv-spot" data-photo={cover ? "" : undefined}>
			{cover && <MediaImage media={cover} sizes="(min-width: 900px) 45vw, 100vw" className="rv-spot__img" priority alt="" />}
			<div className="rv-spot__body">
				{r.rating && <Stars rating={r.rating} />}
				<blockquote className="rv-spot__quote">
					<p>{r.body}</p>
				</blockquote>
				<figcaption className="rv-spot__by">
					<strong>{r.name}</strong>
					{meta && <span>{meta}</span>}
				</figcaption>
				{r.project && (
					<Link href={`/work/${r.project.slug}`} className="rv-spot__link" data-cursor="view">
						See {r.project.title} →
					</Link>
				)}
			</div>
		</figure>
	);
}

export default async function ReviewsPage() {
	const reviews = await listReviews();
	const [top, ...rest] = reviews;
	const rated = reviews.filter((r) => r.rating);
	const average = rated.length >= AVERAGE_FROM ? rated.reduce((n, r) => n + (r.rating ?? 0), 0) / rated.length : null;

	return (
		<div className="rv">
			<section className="rv-hero" data-empty={!top || undefined}>
				<div className="rv-hero__text">
					<p className="home-kicker">Kind words</p>
					<h1 className="rv-hero__title">
						<BrushText text="In their *words*" />
					</h1>
					<p className="rv-hero__lede">
						Weddings, families, brands and late nights on stage. This is what the people in front of the camera say about working together, in their own words.
					</p>
					{average !== null && (
						<div className="rv-score">
							<span className="rv-score__num">{average.toFixed(1)}</span>
							<span className="rv-score__meta">
								<Stars rating={Math.round(average)} />
								<span>
									from {rated.length} review{rated.length === 1 ? "" : "s"}
								</span>
							</span>
						</div>
					)}
					<div className="rv-hero__actions">
						<PillButton href="/work">See the work</PillButton>
						<Link href="/review" className="rv-hero__leave">
							Worked with me? Leave a review →
						</Link>
					</div>
				</div>
				{top ? (
					<Spotlight review={top} />
				) : (
					<p className="rv-hero__empty">The first reviews are on their way.</p>
				)}
			</section>

			{rest.length > 0 && (
				<section className="rv-wall" aria-labelledby="rv-wall-title">
					<h2 id="rv-wall-title" className="home-kicker rv-wall__title">
						More kind words
					</h2>
					<div className="rv-wall__grid" data-few={rest.length < 3 || undefined}>
						{rest.map((r) => (
							<ReviewCard key={r.id} review={r} />
						))}
					</div>
				</section>
			)}

			<div className="about-cta">
				<HomeCta />
			</div>
		</div>
	);
}
