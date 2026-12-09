import type { Metadata } from "next";
import { photoShareImage, shareMetadata } from "@/lib/share";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, ViewTransition } from "react";
import { Lightbox } from "@/components/fx/Lightbox";
import { MediaImage } from "@/components/MediaImage";
import { ReviewCard } from "@/components/ReviewQuote";
import { YouTubeFacade } from "@/components/YouTubeFacade";
import { PAIR_SIZES } from "@/lib/images";
import { CAP_IMAGE_HEIGHT, PAIR_MAX_LOOKAHEAD, PAIR_PORTRAITS, PORTRAIT_MAX_RATIO } from "@/lib/layout-config";
import { getProject, listProjectSlugs } from "@/lib/data";
import { aspectRatio, groupMediaRows } from "@/lib/rows";
import type { ImageMedia } from "@/lib/types";

// Every published project is prerendered. One published later renders on its
// first request, then is cached. Unknown and draft slugs 404 (also cached).
export const dynamicParams = true;

export async function generateStaticParams() {
	return (await listProjectSlugs()).map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const data = await getProject((await params).slug);
	if (!data) return {};
	const { project } = data;
	// The same cover the cards use: the chosen one, else the first photo.
	const cover = project.media.find((m) => m.id === project.coverMediaId && m.kind === "image") ?? project.media.find((m) => m.kind === "image");
	return shareMetadata({
		title: project.title,
		description: project.description || undefined,
		path: `/work/${project.slug}`,
		image: cover?.kind === "image" ? photoShareImage(cover, project.title) : undefined,
	});
}

export default async function ProjectPage({ params }: Props) {
	const data = await getProject((await params).slug);
	if (!data) notFound();
	const { project, related, reviews } = data;
	const images = project.media.filter((m): m is ImageMedia => m.kind === "image");
	const firstImageId = images[0]?.id;
	// The first photo is where the card's cover lands (a shared view transition from /work).
	const photo = (m: ImageMedia, sizes?: string) =>
		m.id === firstImageId ? (
			<ViewTransition name={`photo-${project.slug}`} share="morph" default="none">
				<MediaImage media={m} sizes={sizes} priority />
			</ViewTransition>
		) : (
			<MediaImage media={m} sizes={sizes} />
		);
	const rows = groupMediaRows(project.media, {
		enabled: PAIR_PORTRAITS,
		portraitMaxRatio: PORTRAIT_MAX_RATIO,
		maxLookahead: PAIR_MAX_LOOKAHEAD,
	});

	return (
		<article className="project-column" data-project-id={project.id}>
			<Lightbox images={images}>
				<div className="media-stack" data-cap={CAP_IMAGE_HEIGHT || undefined}>
					{rows.map((row) => {
						if (row.kind === "pair") {
							const [a, b] = row.items;
							// Flex-grow by aspect ratio gives both photos the same height with no crop.
							const rowRatio = aspectRatio(a) + aspectRatio(b);
							return (
								<div key={a.id} className="media-pair" style={{ "--row-ar": rowRatio } as React.CSSProperties}>
									{row.items.map((m) => (
										<div key={m.id} className="media-pair__cell" style={{ flexGrow: aspectRatio(m) }}>
											{photo(m, PAIR_SIZES)}
										</div>
									))}
								</div>
							);
						}
						const m = row.item;
						return m.kind === "image" ? (
							<Fragment key={m.id}>{photo(m)}</Fragment>
						) : (
							<YouTubeFacade key={m.id} youtubeId={m.youtubeId} title={m.title} />
						);
					})}
				</div>
			</Lightbox>

			<footer className="mx-auto max-w-xl px-1 pt-14 pb-20 text-center text-[13px] leading-relaxed text-muted">
				<h1 className="font-bold text-foreground">{project.title}</h1>
				{project.description && <p className="mt-2">{project.description}</p>}
				{project.client && <p className="mt-2">Client: {project.client}</p>}
				{project.credits.length > 0 && (
					<ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
						{project.credits.map((l) => (
							<li key={l.url + l.label}>
								<a href={l.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
									{l.label}
								</a>
							</li>
						))}
					</ul>
				)}
			</footer>

			{reviews.length > 0 && (
				<section className="project-reviews" aria-labelledby="project-reviews-h">
					<h2 id="project-reviews-h" className="project-reviews__heading">
						What they said
					</h2>
					<div className="project-reviews__list">
						{reviews.map((r) => (
							<ReviewCard key={r.id} review={r} showProject={false} />
						))}
					</div>
				</section>
			)}

			{related.length > 0 && (
				<nav aria-label="More projects" className="border-t border-line pt-8 pb-24">
					<ul className="grid grid-cols-3 gap-4 text-center text-[11px] tracking-[0.14em] uppercase">
						{related.map((p) => (
							<li key={p.id} className="min-w-0 break-words">
								<Link href={`/work/${p.slug}`} className="hover:text-muted">
									{p.title}
								</Link>
							</li>
						))}
					</ul>
				</nav>
			)}
		</article>
	);
}
