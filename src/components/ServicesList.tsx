"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/MediaImage";
import { GRID_SIZES } from "@/lib/images";
import type { ImageMedia } from "@/lib/types";

export interface ServiceRow {
	id: string;
	name: string;
	summary: string;
	includes: string[];
	price: string | null;
	photo: ImageMedia | null;
	workHref: string | null;
}

/**
 * /services: the list of services beside a sticky photo panel (wide screens).
 *
 * - The panel shows one service at a time, crossfading: the one hovered, else
 *   the one open, else the one crossing the middle of the screen as you scroll.
 *   Under it, the service's summary, price and "See the work".
 * - Hovering a row wipes it with a solid ink fill and flips its colours.
 * - Clicking opens its details (one at a time; /services#<id> opens one).
 *   Below 1000px there is no panel: the photo shows inside the details.
 */
export function ServicesList({ services }: { services: ServiceRow[] }) {
	const [hovered, setHovered] = useState<string | null>(null);
	const [open, setOpen] = useState<string | null>(null);
	const [inView, setInView] = useState<string | null>(services[0]?.id ?? null);
	const listRef = useRef<HTMLOListElement>(null);

	useEffect(() => {
		const fromHash = () => {
			const id = decodeURIComponent(location.hash.slice(1));
			if (services.some((s) => s.id === id)) setOpen(id);
		};
		fromHash();
		window.addEventListener("hashchange", fromHash);
		return () => window.removeEventListener("hashchange", fromHash);
	}, [services]);

	// The row crossing the middle of the screen drives the panel while nothing is hovered.
	useEffect(() => {
		const rows = listRef.current?.querySelectorAll<HTMLElement>(".svc");
		if (!rows?.length) return;
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) if (e.isIntersecting) setInView(e.target.id);
			},
			{ rootMargin: "-45% 0px -45% 0px" },
		);
		rows.forEach((r) => io.observe(r));
		return () => io.disconnect();
	}, [services]);

	const active = services.find((s) => s.id === (hovered ?? open ?? inView)) ?? services[0];
	const withPhotos = services.filter((s) => s.photo);

	return (
		<div className="svc-split" data-panel={withPhotos.length > 0 || undefined}>
			<ol ref={listRef} className="svc-list" data-hovering={hovered ? "" : undefined} onPointerLeave={() => setHovered(null)}>
				{services.map((s, i) => {
					const isOpen = open === s.id;
					return (
						<li key={s.id} id={s.id} className="svc" data-open={isOpen || undefined} data-hovered={hovered === s.id || undefined}>
							<button
								type="button"
								className="svc__head"
								aria-expanded={isOpen}
								aria-controls={`svc-${s.id}`}
								onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(s.id)}
								onClick={() => {
									const next = isOpen ? null : s.id;
									setOpen(next);
									history.replaceState(null, "", next ? `#${next}` : location.pathname);
								}}
							>
								<span className="svc__num">{String(i + 1).padStart(2, "0")}</span>
								<span className="svc__name">{s.name}</span>
								{s.price && <span className="svc__price">{s.price}</span>}
								<span className="svc__icon" aria-hidden="true" />
							</button>
							<div className="svc__panel" id={`svc-${s.id}`} role="region" aria-label={s.name} inert={!isOpen}>
								<div className="svc__panel-inner">
									<div className="svc__body">
										{s.photo && (
											<div className="svc__photo">
												<MediaImage media={s.photo} sizes={GRID_SIZES} className="svc__img" alt="" />
											</div>
										)}
										<div className="svc__text">
											<p className="svc__summary">{s.summary}</p>
											{s.includes.length > 0 && (
												<ul className="svc__includes">
													{s.includes.map((item) => (
														<li key={item}>{item}</li>
													))}
												</ul>
											)}
											<div className="svc__links">
												<Link href="/contact" className="svc__link">
													Enquire →
												</Link>
												{s.workHref && (
													<Link href={s.workHref} className="svc__link">
														See the work →
													</Link>
												)}
											</div>
										</div>
									</div>
								</div>
							</div>
						</li>
					);
				})}
			</ol>

			{withPhotos.length > 0 && active && (
				<aside className="svc-stage" aria-hidden="true">
					<div className="svc-stage__photos">
						{withPhotos.map((s) => (
							<span key={s.id} className="svc-stage__frame" data-on={s.id === active.id || undefined}>
								<MediaImage media={s.photo!} sizes="(min-width: 1000px) 40vw, 1px" className="svc-stage__img" alt="" />
							</span>
						))}
						<span className="svc-stage__tag">{active.name}</span>
					</div>
					<div className="svc-stage__text" key={active.id}>
						<p className="svc-stage__summary">{active.summary}</p>
						<p className="svc-stage__meta">
							{active.price && <span>{active.price}</span>}
							{active.workHref && (
								<Link href={active.workHref} tabIndex={-1}>
									See the work →
								</Link>
							)}
						</p>
					</div>
				</aside>
			)}
		</div>
	);
}
