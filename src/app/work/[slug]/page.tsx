import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MediaImage } from "@/components/MediaImage";
import { YouTubeFacade } from "@/components/YouTubeFacade";
import { PAIR_SIZES, imageUrl } from "@/lib/images";
import { CAP_IMAGE_HEIGHT, PAIR_MAX_LOOKAHEAD, PAIR_PORTRAITS, PORTRAIT_MAX_RATIO } from "@/lib/layout-config";
import { getProjectBySlug, getPublishedProjects, getRelatedProjects } from "@/lib/projects";
import { aspectRatio, groupMediaRows } from "@/lib/rows";

// Fully static: every published project is prerendered; unknown slugs 404.
export const dynamicParams = false;

export function generateStaticParams() {
	return getPublishedProjects().map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const project = getProjectBySlug((await params).slug);
	if (!project) return {};
	const cover = project.media.find((m) => m.id === project.coverMediaId);
	return {
		title: project.title,
		description: project.description ?? undefined,
		openGraph:
			cover?.kind === "image" ? { images: [{ url: imageUrl(cover.r2Key, 1200), width: 1200 }] } : undefined,
	};
}

export default async function ProjectPage({ params }: Props) {
	const project = getProjectBySlug((await params).slug);
	if (!project) notFound();
	const related = getRelatedProjects(project.slug);
	const firstImageId = project.media.find((m) => m.kind === "image")?.id;
	const rows = groupMediaRows(project.media, {
		enabled: PAIR_PORTRAITS,
		portraitMaxRatio: PORTRAIT_MAX_RATIO,
		maxLookahead: PAIR_MAX_LOOKAHEAD,
	});

	return (
		<article className="project-column">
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
										<MediaImage media={m} sizes={PAIR_SIZES} priority={m.id === firstImageId} />
									</div>
								))}
							</div>
						);
					}
					const m = row.item;
					return m.kind === "image" ? (
						<MediaImage key={m.id} media={m} priority={m.id === firstImageId} />
					) : (
						<YouTubeFacade key={m.id} youtubeId={m.youtubeId} title={m.title} />
					);
				})}
			</div>

			<footer className="mx-auto max-w-xl px-1 pt-14 pb-20 text-center text-[13px] leading-relaxed text-muted">
				<h1 className="font-bold text-foreground">{project.title}</h1>
				{project.description && <p className="mt-2">{project.description}</p>}
				{project.links && project.links.length > 0 && (
					<ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
						{project.links.map((l) => (
							<li key={l.href + l.label}>
								<a href={l.href} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
									{l.label}
								</a>
							</li>
						))}
					</ul>
				)}
			</footer>

			{related.length > 0 && (
				<nav aria-label="More projects" className="border-t border-neutral-200 pt-8 pb-24">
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
