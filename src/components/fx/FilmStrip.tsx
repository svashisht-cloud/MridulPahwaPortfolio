"use client";

import Link from "next/link";
import { useRef } from "react";
import { MediaImage } from "@/components/MediaImage";
import type { StripFrame } from "@/lib/types";
import { reducedMotion } from "./motion";

/**
 * A contact sheet to drag through. It is a native horizontal scroller (touch,
 * trackpad and keyboard work as usual); a mouse can also grab it and fling it,
 * and it glides to a stop. A click without a drag opens the frame's project.
 */
export function FilmStrip({ frames }: { frames: StripFrame[] }) {
	const ref = useRef<HTMLDivElement>(null);
	const dragged = useRef(false);

	const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		const el = ref.current;
		if (!el || e.pointerType !== "mouse" || e.button !== 0) return;
		const startX = e.clientX;
		const startScroll = el.scrollLeft;
		let lastX = e.clientX;
		let lastT = performance.now();
		let v = 0;
		dragged.current = false;
		el.dataset.grabbing = "";

		const move = (ev: PointerEvent) => {
			const dx = ev.clientX - startX;
			if (!dragged.current && Math.abs(dx) > 5) {
				dragged.current = true;
				el.setPointerCapture(e.pointerId);
			}
			const now = performance.now();
			v = ((ev.clientX - lastX) / Math.max(1, now - lastT)) * 16;
			lastX = ev.clientX;
			lastT = now;
			el.scrollLeft = startScroll - dx;
		};
		const up = () => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			delete el.dataset.grabbing;
			if (reducedMotion()) return;
			const glide = () => {
				v *= 0.94;
				el.scrollLeft -= v;
				if (Math.abs(v) > 0.5) requestAnimationFrame(glide);
			};
			requestAnimationFrame(glide);
		};
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", up);
	};

	return (
		<div
			ref={ref}
			className="film-strip"
			tabIndex={0}
			role="region"
			aria-label="Film strip of recent work (scroll sideways)"
			data-cursor="drag"
			onPointerDown={onPointerDown}
			onClickCapture={(e) => {
				if (dragged.current) {
					e.preventDefault();
					e.stopPropagation();
				}
			}}
			onDragStart={(e) => e.preventDefault()}
		>
			<ol className="film-strip__reel">
				{frames.map((f, i) => (
					<li key={f.image.id} className="film-strip__frame">
						<Link href={`/work/${f.project.slug}`} className="film-strip__link" draggable={false}>
							<span className="film-strip__photo">
								<MediaImage media={f.image} sizes="(min-width: 768px) 30vw, 70vw" className="film-strip__img" alt="" />
							</span>
							<span className="film-strip__caption">
								<span>{String(i + 1).padStart(2, "0")}A</span>
								<span>{f.project.title}</span>
							</span>
						</Link>
					</li>
				))}
			</ol>
		</div>
	);
}
