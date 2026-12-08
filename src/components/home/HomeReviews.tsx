import Link from "next/link";
import { TrustedStrip } from "@/components/TrustedStrip";
import type { Review, TrustedContent } from "@/lib/types";
import { BrushText } from "./BrushText";
import { ReviewCarousel } from "./ReviewCarousel";

/** "Kind words": the reviews chosen for home, then the "Trusted by" strip. */
export function HomeReviews({ reviews, trusted }: { reviews: Review[]; trusted: TrustedContent }) {
	return (
		<div className="home-reviews">
			{reviews.length > 0 && (
				<>
					<p className="home-kicker reveal">Kind words</p>
					<h2 className="home-reviews__heading reveal">
						<BrushText text="In their *words*" />
					</h2>
					<ReviewCarousel reviews={reviews} />
					<Link className="home-reviews__all" href="/reviews">
						Read all reviews →
					</Link>
				</>
			)}
			<TrustedStrip trusted={trusted} />
		</div>
	);
}
