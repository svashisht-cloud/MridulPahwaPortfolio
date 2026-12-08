"use client";

import Link from "next/link";
import { startTransition, useEffect, useRef, useState, ViewTransition } from "react";
import { FloatPreview } from "@/components/fx/FloatPreview";
import { TiltCard } from "@/components/fx/TiltCard";
import { GRID_SIZES } from "@/lib/images";
import type { ProjectCard } from "@/lib/types";
import { MediaImage } from "./MediaImage";

type View = "grid" | "list";
const VIEW_KEY = "mp_work_view";
/** How long each photo shows while a card flips through its peek photos. */
const FLIP_MS = 800;

/**
 * The projects browser (/work and category pages): optional category chips
 * (`?c=<slug>`, filtered in the browser so the page stays static), a grid or
 * list view (remembered), cards that tilt and flip through a few photos on
 * hover, and a list whose rows float their cover beside the cursor. The cover
 * is a shared view transition, so it morphs into the project page.
 */
export function WorkBrowser({
	projects,
	filters = false,
	priorityCount = 2,
}: {
	projects: ProjectCard[];
	filters?: boolean;
	priorityCount?: number;
}) {
	const [view, setView] = useState<View>("grid");
	const [cat, setCat] = useState<string | null>(null);
	const [hovered, setHovered] = useState<string | null>(null);

	const categories = filters
		? [...new Map(projects.flatMap((p) => (p.category ? [[p.category.slug, p.category] as const] : []))).values()]
		: [];

	useEffect(() => {
		const stored = localStorage.getItem(VIEW_KEY);
		const fromUrl = new URLSearchParams(location.search).get("c");
		/* eslint-disable react-hooks/set-state-in-effect -- browser-only state (storage, URL), read after hydration */
		if (stored === "list") setView("list");
		if (filters && fromUrl && categories.some((c) => c.slug === fromUrl)) setCat(fromUrl);
		/* eslint-enable react-hooks/set-state-in-effect */
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
	}, []);

	const pickCat = (slug: string | null) => {
		const url = new URL(location.href);
		if (slug) url.searchParams.set("c", slug);
		else url.searchParams.delete("c");
		history.replaceState(history.state, "", url);
		startTransition(() => setCat(slug)); // a transition, so the cards animate into place
	};
	const pickView = (v: View) => {
		localStorage.setItem(VIEW_KEY, v);
		startTransition(() => setView(v));
	};

	const shown = cat ? projects.filter((p) => p.category?.slug === cat) : projects;

	return (
		<div className="work">
			<div className="work__bar">
				{filters && categories.length > 1 ? (
					<div className="chips" role="group" aria-label="Filter by category">
						<button type="button" className="chip" aria-pressed={cat === null} onClick={() => pickCat(null)}>
							All <span className="chip__count">{projects.length}</span>
						</button>
						{categories.map((c) => (
							<button key={c.slug} type="button" className="chip" aria-pressed={cat === c.slug} onClick={() => pickCat(c.slug)}>
								{c.name} <span className="chip__count">{projects.filter((p) => p.category?.slug === c.slug).length}</span>
							</button>
						))}
					</div>
				) : (
					<p className="work__count">
						{projects.length} {projects.length === 1 ? "project" : "projects"}
					</p>
				)}
				<div className="view-switch" role="group" aria-label="Layout">
					<button type="button" aria-pressed={view === "grid"} onClick={() => pickView("grid")} title="Grid">
						<GridIcon />
						<span className="sr-only">Grid</span>
					</button>
					<button type="button" aria-pressed={view === "list"} onClick={() => pickView("list")} title="List">
						<ListIcon />
						<span className="sr-only">List</span>
					</button>
				</div>
			</div>

			{view === "grid" ? (
				<ul className="work-grid">
					{shown.map((p, i) => (
						<ViewTransition key={p.id}>
							<li>
								<GridCard project={p} priority={i < priorityCount} />
							</li>
						</ViewTransition>
					))}
				</ul>
			) : (
				<>
					<ol className="work-list" data-hovering={hovered ? "" : undefined} onPointerLeave={() => setHovered(null)}>
						{shown.map((p, i) => (
							<ViewTransition key={p.id}>
								<li data-hovered={hovered === p.id || undefined}>
									<Link href={`/work/${p.slug}`} className="work-row" onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(p.id)}>
										<span className="work-row__num">{String(i + 1).padStart(2, "0")}</span>
										<span className="work-row__title">{p.title}</span>
										<span className="work-row__meta">{p.category?.name}</span>
										<span className="work-row__year">{p.year}</span>
									</Link>
								</li>
							</ViewTransition>
						))}
					</ol>
					<FloatPreview items={shown.flatMap((p) => (p.cover ? [{ key: p.id, media: p.cover }] : []))} activeKey={hovered} />
				</>
			)}
		</div>
	);
}

/** A grid card: tilts toward the cursor and, while hovered, flips through its peek photos (loaded on first hover). */
function GridCard({ project: p, priority }: { project: ProjectCard; priority: boolean }) {
	const [armed, setArmed] = useState(false); // peek photos are rendered (so fetched) only after a first hover
	const [frame, setFrame] = useState(0);
	const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
	const frames = p.peek.length;

	const start = (e: React.PointerEvent) => {
		if (e.pointerType !== "mouse" || frames === 0) return;
		setArmed(true);
		clearInterval(timer.current);
		timer.current = setInterval(() => setFrame((f) => (f + 1) % (frames + 1)), FLIP_MS);
	};
	const stop = () => {
		clearInterval(timer.current);
		setFrame(0);
	};
	useEffect(() => () => clearInterval(timer.current), []);

	return (
		<Link href={`/work/${p.slug}`} className="work-card" onPointerEnter={start} onPointerLeave={stop} data-cursor="view">
			<TiltCard className="work-card__tilt">
				<div className="work-card__media" data-frame={frame}>
					{p.cover && (
						<ViewTransition name={`photo-${p.slug}`} share="morph" default="none">
							<MediaImage media={p.cover} sizes={GRID_SIZES} className="work-card__img" priority={priority} alt="" />
						</ViewTransition>
					)}
					{armed &&
						p.peek.map((m, i) => (
							<span key={m.id} className="work-card__peek" data-on={frame === i + 1 || undefined}>
								<MediaImage media={m} sizes={GRID_SIZES} className="work-card__img" alt="" />
							</span>
						))}
					{frames > 0 && (
						<span className="work-card__dots" aria-hidden="true">
							{Array.from({ length: frames + 1 }, (_, i) => (
								<span key={i} data-on={frame === i || undefined} />
							))}
						</span>
					)}
				</div>
			</TiltCard>
			<span className="work-card__text">
				<span className="work-card__title">{p.title}</span>
				<span className="work-card__meta">
					{[p.category?.name, p.year].filter(Boolean).join(" · ")}
					<span className="work-card__cta" aria-hidden="true">
						View project →
					</span>
				</span>
			</span>
		</Link>
	);
}

function GridIcon() {
	return (
		<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
			<rect x="1" y="1" width="6" height="6" fill="currentColor" />
			<rect x="9" y="1" width="6" height="6" fill="currentColor" />
			<rect x="1" y="9" width="6" height="6" fill="currentColor" />
			<rect x="9" y="9" width="6" height="6" fill="currentColor" />
		</svg>
	);
}
function ListIcon() {
	return (
		<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
			<rect x="1" y="2" width="14" height="2" fill="currentColor" />
			<rect x="1" y="7" width="14" height="2" fill="currentColor" />
			<rect x="1" y="12" width="14" height="2" fill="currentColor" />
		</svg>
	);
}
