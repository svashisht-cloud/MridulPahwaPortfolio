"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/MediaImage";
import type { ImageMedia } from "@/lib/types";
import { reducedMotion } from "./motion";

export interface Polaroid {
	href: string;
	caption: string;
	media: ImageMedia;
}

interface Body {
	x: number; // 0..1 of the pile's free width
	y: number; // 0..1 of the pile's free height
	r: number; // degrees
	z: number;
}

/** Same scatter on the server and in the browser (no hydration mismatch); `seed` changes it. */
function scatter(count: number, seed: number): Body[] {
	let s = seed * 9301 + 49297;
	const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;
	return Array.from({ length: count }, (_, i) => {
		const col = i % 3;
		const row = Math.floor(i / 3);
		return {
			x: Math.min(1, Math.max(0, col / 2 + (rand() - 0.5) * 0.3)),
			y: Math.min(1, Math.max(0, row / Math.max(1, Math.ceil(count / 3) - 1) + (rand() - 0.5) * 0.4)),
			r: (rand() - 0.5) * 24,
			z: i + 1,
		};
	});
}

/**
 * A pile of polaroids to play with: drag one and let go to toss it (it glides
 * and bounces off the edges), grabbing brings it to the top, Shuffle deals
 * them again. A click without a drag opens the project. Keyboard and screen
 * reader users get the same links in order.
 */
export function PolaroidPile({ items }: { items: Polaroid[] }) {
	const pileRef = useRef<HTMLDivElement>(null);
	const cards = useRef<(HTMLAnchorElement | null)[]>([]);
	const bodies = useRef<Body[]>(scatter(items.length, 1));
	const [seed, setSeed] = useState(1);
	const top = useRef(items.length);
	const dragged = useRef(false);

	/** Free area: the pile minus one card, in px. */
	const bounds = useCallback(() => {
		const pile = pileRef.current;
		const card = cards.current[0];
		if (!pile || !card) return { w: 0, h: 0 };
		// 40: the cards' 20px inset on each side, so a tilted card stays on the table.
		return {
			w: Math.max(0, pile.clientWidth - card.offsetWidth - 40),
			h: Math.max(0, pile.clientHeight - card.offsetHeight - 40),
		};
	}, []);

	const place = useCallback(
		(i: number) => {
			const el = cards.current[i];
			const b = bodies.current[i];
			if (!el || !b) return;
			const { w, h } = bounds();
			el.style.transform = `translate3d(${b.x * w}px, ${b.y * h}px, 0) rotate(${b.r}deg)`;
			el.style.zIndex = String(b.z);
		},
		[bounds],
	);

	useEffect(() => {
		const all = () => items.forEach((_, i) => place(i));
		all();
		const ro = new ResizeObserver(all);
		if (pileRef.current) ro.observe(pileRef.current);
		return () => ro.disconnect();
	}, [items, place]);

	const shuffle = () => {
		const next = seed + 1;
		setSeed(next);
		const fresh = scatter(items.length, next);
		bodies.current = fresh.map((b, i) => ({
			...b,
			z: bodies.current[i]?.z ?? b.z,
		}));
		cards.current.forEach((el) => el?.classList.add("polaroid--settle"));
		items.forEach((_, i) => place(i));
		setTimeout(() => cards.current.forEach((el) => el?.classList.remove("polaroid--settle")), 700);
	};

	const onPointerDown = (i: number) => (e: React.PointerEvent<HTMLAnchorElement>) => {
		if (e.button !== 0) return;
		const el = cards.current[i];
		const b = bodies.current[i];
		if (!el || !b) return;
		el.setPointerCapture(e.pointerId);
		b.z = ++top.current;
		el.classList.add("polaroid--held");
		dragged.current = false;
		const { w, h } = bounds();
		const startX = e.clientX;
		const startY = e.clientY;
		const ox = b.x * w;
		const oy = b.y * h;
		let vx = 0;
		let vy = 0;
		let lastX = e.clientX;
		let lastY = e.clientY;
		let lastT = performance.now();

		const move = (ev: PointerEvent) => {
			const dx = ev.clientX - startX;
			const dy = ev.clientY - startY;
			if (Math.abs(dx) + Math.abs(dy) > 5) dragged.current = true;
			const now = performance.now();
			const dt = Math.max(1, now - lastT);
			vx = ((ev.clientX - lastX) / dt) * 16;
			vy = ((ev.clientY - lastY) / dt) * 16;
			lastX = ev.clientX;
			lastY = ev.clientY;
			lastT = now;
			b.x = w ? Math.min(1, Math.max(0, (ox + dx) / w)) : 0;
			b.y = h ? Math.min(1, Math.max(0, (oy + dy) / h)) : 0;
			b.r = Math.max(-25, Math.min(25, b.r + vx * 0.15));
			place(i);
		};
		const up = () => {
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			el.classList.remove("polaroid--held");
			if (reducedMotion() || !w || !h) return;
			// Toss: glide with friction, bouncing off the edges.
			const glide = () => {
				vx *= 0.92;
				vy *= 0.92;
				let x = b.x * w + vx;
				let y = b.y * h + vy;
				if (x < 0 || x > w) {
					vx = -vx * 0.6;
					x = Math.min(w, Math.max(0, x));
				}
				if (y < 0 || y > h) {
					vy = -vy * 0.6;
					y = Math.min(h, Math.max(0, y));
				}
				b.x = x / w;
				b.y = y / h;
				b.r += vx * 0.08;
				place(i);
				if (Math.abs(vx) + Math.abs(vy) > 0.4) requestAnimationFrame(glide);
			};
			requestAnimationFrame(glide);
		};
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
		place(i);
	};

	const initial = scatter(items.length, 1); // the first deal, also rendered on the server
	return (
		<div className="pile">
			<div className="pile__toolbar">
				<p className="pile__hint" aria-hidden="true">
					Drag them around. Toss one.
				</p>
				<button type="button" className="pile__shuffle" onClick={shuffle}>
					Shuffle ↻
				</button>
			</div>
			<div ref={pileRef} className="pile__table">
				{items.map((p, i) => (
					<Link
						key={p.href + i}
						ref={(el) => {
							cards.current[i] = el;
						}}
						href={p.href}
						className="polaroid"
						draggable={false}
						data-cursor="drag"
						onPointerDown={onPointerDown(i)}
						onClick={(e) => {
							if (dragged.current) e.preventDefault();
						}}
						style={{ transform: `rotate(${initial[i]?.r ?? 0}deg)` }}
					>
						<span className="polaroid__photo">
							<MediaImage media={p.media} sizes="300px" className="polaroid__img" alt="" />
						</span>
						<span className="polaroid__caption">{p.caption}</span>
					</Link>
				))}
			</div>
		</div>
	);
}
