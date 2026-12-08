"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloatPreview } from "@/components/fx/FloatPreview";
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
 * /services as a hover list. Hovering a name floats its photo beside the
 * cursor and dims the others; clicking opens its details (one at a time),
 * and the floating photo steps aside over the open one so it can be read.
 * On touch screens the photo shows inside the opened details instead.
 * /services#<id> opens that service.
 */
export function ServicesList({ services }: { services: ServiceRow[] }) {
	const [hovered, setHovered] = useState<string | null>(null);
	const [open, setOpen] = useState<string | null>(null);

	useEffect(() => {
		const fromHash = () => {
			const id = decodeURIComponent(location.hash.slice(1));
			if (services.some((s) => s.id === id)) setOpen(id);
		};
		fromHash();
		window.addEventListener("hashchange", fromHash);
		return () => window.removeEventListener("hashchange", fromHash);
	}, [services]);

	return (
		<>
			<ol className="svc-list" data-hovering={hovered ? "" : undefined} onPointerLeave={() => setHovered(null)}>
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
			<FloatPreview
				items={services.flatMap((s) => (s.photo ? [{ key: s.id, media: s.photo }] : []))}
				activeKey={hovered !== open ? hovered : null}
			/>
		</>
	);
}
