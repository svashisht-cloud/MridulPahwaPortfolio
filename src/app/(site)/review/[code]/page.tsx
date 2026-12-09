import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MediaImage } from "@/components/MediaImage";
import { ReviewForm } from "@/components/ReviewForm";
import { REVIEW_PAGE_PROJECTS, getReviewPage, getSettings, listReviewLinkCodes } from "@/lib/data";
import { isReviewCode } from "@/lib/reviews";
import { photoShareImage, shareMetadata } from "@/lib/share";

// Links made after a deploy render on first visit, then are cached. Unknown or
// switched-off codes 404; switching a link re-renders its page.
export const dynamicParams = true;

export async function generateStaticParams() {
	return (await listReviewLinkCodes()).map((code) => ({ code }));
}

type Props = { params: Promise<{ code: string }> };

/** The preview when Mridul sends the link: "How was <project>?" over its cover. Same cached query as the page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { code } = await params;
	const link = isReviewCode(code) ? (await getReviewPage(code)).link : null;
	const cover = link?.project?.cover;
	return {
		...shareMetadata({
			title: link?.project ? `How was ${link.project.title}?` : "Leave a review",
			description: "A few honest words about working together. It takes about two minutes.",
			path: `/review/${code}`,
			image: cover ? photoShareImage(cover) : undefined,
		}),
		robots: { index: false, follow: false },
	};
}

/** A review link for one customer or project: /review/<code>. */
export default async function ReviewLinkPage({ params }: Props) {
	const { code } = await params;
	if (!isReviewCode(code)) notFound();
	const [{ link, projects }, settings] = await Promise.all([getReviewPage(code), getSettings()]);
	if (!link) notFound();
	const who = link.label ? `Hi ${link.label}! ` : "";
	// "While you're here" suggests other work, not the project they were just in.
	const others = projects.filter((p) => p.id !== link.projectId).slice(0, REVIEW_PAGE_PROJECTS);
	return (
		<div className="page-column review-page">
			{/* Hidden once the review is sent (CSS): the thank-you takes the page. */}
			<header className="review-page__intro">
				{link.project?.cover && (
					<div className="review-page__cover">
						<MediaImage media={link.project.cover} sizes="(min-width: 700px) 640px, 100vw" priority alt="" />
					</div>
				)}
				<p className="review-page__kicker">A small favour</p>
				<h1 className="page-title">{link.project ? <>How was {link.project.title}?</> : "How was it?"}</h1>
				<p className="contact__lede">
					{who}A few honest words about working together help others decide, and they mean the world to me. It takes about two minutes.
				</p>
			</header>
			<ReviewForm
				code={link.code}
				googleReviewUrl={settings.googleReviewUrl || undefined}
				instagramUrl={settings.socials.find((s) => s.label === "Instagram")?.url}
				projects={others}
			/>
		</div>
	);
}
