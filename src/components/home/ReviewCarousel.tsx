"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/MediaImage";
import { Stars, reviewByline } from "@/components/ReviewQuote";
import { reducedMotion } from "@/components/fx/motion";
import type { Review } from "@/lib/types";

const EVERY_MS = 7000;
const SWIPE_PX = 50;

/**
 * One big quote at a time. It advances every 7s, and can be changed with the
 * arrows, the dots, a swipe or drag, or the arrow keys when focused. It pauses
 * while hovered, focused or off screen. Under reduced motion the CSS shows
 * every quote as a still list and the controls hide.
 */
export function ReviewCarousel({ reviews }: { reviews: Review[] }) {
	const [at, setAt] = useState(0);
	const [paused, setPaused] = useState(false);
	const [visible, setVisible] = useState(false);
	const root = useRef<HTMLDivElement>(null);
	const startX = useRef<number | null>(null);
	const n = reviews.length;
	const go = useCallback((i: number) => setAt(((i % n) + n) % n), [n]);

	useEffect(() => {
		const el = root.current;
		if (!el) return;
		const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
		io.observe(el);
		return () => io.disconnect();
	}, []);

	useEffect(() => {
		if (n < 2 || paused || !visible || reducedMotion()) return;
		const t = setTimeout(() => go(at + 1), EVERY_MS);
		return () => clearTimeout(t);
	}, [at, n, paused, visible, go]);

	return (
		<div
			ref={root}
			className="kw"
			role="region"
			aria-roledescription="carousel"
			aria-label="Reviews"
			onMouseEnter={() => setPaused(true)}
			onMouseLeave={() => setPaused(false)}
			onFocus={() => setPaused(true)}
			onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setPaused(false)}
			onKeyDown={(e) => {
				if (e.key === "ArrowRight") go(at + 1);
				else if (e.key === "ArrowLeft") go(at - 1);
			}}
			onPointerDown={(e) => {
				startX.current = e.clientX;
			}}
			onPointerUp={(e) => {
				if (startX.current === null) return;
				const dx = e.clientX - startX.current;
				startX.current = null;
				if (Math.abs(dx) > SWIPE_PX) go(at + (dx < 0 ? 1 : -1));
			}}
			data-cursor={n > 1 ? "drag" : undefined}
		>
			<div className="kw__slides">
				{reviews.map((r, i) => {
					const meta = reviewByline(r);
					return (
						<figure
							key={r.id}
							className="kw__slide"
							data-active={i === at || undefined}
							aria-roledescription="slide"
							aria-label={`${i + 1} of ${n}`}
							aria-hidden={i !== at || undefined}
							inert={i !== at || undefined}
						>
							{r.rating && <Stars rating={r.rating} />}
							<blockquote className="kw__quote">
								<p>{r.body}</p>
							</blockquote>
							<figcaption className="kw__by">
								{r.project?.cover && <MediaImage media={r.project.cover} sizes="64px" className="kw__face" alt="" />}
								<span>
									<strong>{r.name}</strong>
									{meta && <span className="kw__meta">{meta}</span>}
									{r.project && (
										<Link className="kw__link" href={`/work/${r.project.slug}`}>
											See their story →
										</Link>
									)}
								</span>
							</figcaption>
						</figure>
					);
				})}
			</div>
			{n > 1 && (
				<div className="kw__nav">
					<button type="button" className="kw__arrow" onClick={() => go(at - 1)} aria-label="Previous review">
						←
					</button>
					<div className="kw__dots">
						{reviews.map((r, i) => (
							<button
								key={r.id}
								type="button"
								className="kw__dot"
								aria-label={`Review ${i + 1}`}
								aria-current={i === at || undefined}
								onClick={() => go(i)}
							/>
						))}
					</div>
					<button type="button" className="kw__arrow" onClick={() => go(at + 1)} aria-label="Next review">
						→
					</button>
				</div>
			)}
		</div>
	);
}
