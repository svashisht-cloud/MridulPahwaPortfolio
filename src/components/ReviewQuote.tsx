import Link from "next/link";
import { MediaImage } from "@/components/MediaImage";
import type { Review } from "@/lib/types";

/** Five stars, the first `rating` filled. Screen readers get "Rated N out of 5". */
export function Stars({ rating }: { rating: number }) {
	return (
		<span className="stars" role="img" aria-label={`Rated ${rating} out of 5`}>
			{[1, 2, 3, 4, 5].map((n) => (
				<svg key={n} viewBox="0 0 24 24" aria-hidden="true" data-on={n <= rating ? "" : undefined}>
					<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
				</svg>
			))}
		</span>
	);
}

/** Who wrote it: name, then event and city. */
export function reviewByline(r: Pick<Review, "event" | "city">): string {
	return [r.event, r.city].filter(Boolean).join(" · ");
}

/**
 * One review as a card: stars, the words, the name, and the project it is
 * about (a small round cover and a link) when that project is published.
 */
export function ReviewCard({ review, showProject = true }: { review: Review; showProject?: boolean }) {
	const meta = reviewByline(review);
	return (
		<figure className="review-card">
			{review.rating && <Stars rating={review.rating} />}
			<blockquote className="review-card__body">
				{review.body.split("\n\n").map((p, i) => (
					<p key={i}>{p}</p>
				))}
			</blockquote>
			<figcaption className="review-card__by">
				{showProject && review.project?.cover && (
					<MediaImage media={review.project.cover} sizes="48px" className="review-card__face" alt="" />
				)}
				<span>
					<strong>{review.name}</strong>
					{meta && <span className="review-card__meta">{meta}</span>}
				</span>
			</figcaption>
			{showProject && review.project && (
				<Link className="review-card__link" href={`/work/${review.project.slug}`}>
					See {review.project.title} →
				</Link>
			)}
		</figure>
	);
}
