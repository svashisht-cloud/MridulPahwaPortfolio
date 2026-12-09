import type { Metadata } from "next";
import { shareMetadata } from "@/lib/share";
import { ReviewForm } from "@/components/ReviewForm";
import { REVIEW_PAGE_PROJECTS, getReviewPage, getSettings } from "@/lib/data";

export const metadata: Metadata = {
	...shareMetadata({ title: "Leave a review", description: "Tell Mridul how your shoot went. It takes a minute.", path: "/review" }),
	robots: { index: false, follow: false },
};

/** The general review link: Mridul shares /review with anyone. */
export default async function ReviewPage() {
	const [settings, { projects }] = await Promise.all([getSettings(), getReviewPage(null)]);
	return (
		<div className="page-column review-page">
			{/* Hidden once the review is sent (CSS): the thank-you takes the page. */}
			<header className="review-page__intro">
				<p className="review-page__kicker">A small favour</p>
				<h1 className="page-title">How was it?</h1>
				<p className="contact__lede">
					A few honest words about working together help other couples and brands decide, and they mean the world to me. It takes about two minutes.
				</p>
			</header>
			<ReviewForm
				googleReviewUrl={settings.googleReviewUrl || undefined}
				instagramUrl={settings.socials.find((s) => s.label === "Instagram")?.url}
				projects={projects.slice(0, REVIEW_PAGE_PROJECTS)}
			/>
		</div>
	);
}
