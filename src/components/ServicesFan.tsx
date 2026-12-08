"use client";

import { useEffect, useRef } from "react";
import { finePointer, reducedMotion } from "@/components/fx/motion";
import { MediaImage } from "@/components/MediaImage";
import type { ImageMedia } from "@/lib/types";

export interface FanItem {
	id: string;
	name: string;
	photo: ImageMedia;
}

/**
 * The /services hero's prints: one photo per service, fanned out like prints
 * on a table. They spread from a stack on load (CSS), drift with the mouse
 * (each by a different depth), and a print lifts and straightens on hover. A
 * print links to its service, which opens it in the list below.
 */
export function ServicesFan({ items }: { items: FanItem[] }) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const el = ref.current;
		if (!el || !finePointer() || reducedMotion()) return;
		let raf = 0;
		let x = 0;
		let y = 0;
		let tx = 0;
		let ty = 0;
		const tick = () => {
			x += (tx - x) * 0.08;
			y += (ty - y) * 0.08;
			el.style.setProperty("--mx", x.toFixed(3));
			el.style.setProperty("--my", y.toFixed(3));
			if (Math.abs(tx - x) > 0.001 || Math.abs(ty - y) > 0.001) raf = requestAnimationFrame(tick);
			else raf = 0;
		};
		const move = (e: PointerEvent) => {
			tx = e.clientX / innerWidth - 0.5;
			ty = e.clientY / innerHeight - 0.5;
			if (!raf) raf = requestAnimationFrame(tick);
		};
		window.addEventListener("pointermove", move, { passive: true });
		return () => {
			window.removeEventListener("pointermove", move);
			cancelAnimationFrame(raf);
		};
	}, []);

	if (items.length === 0) return null;
	const mid = (items.length - 1) / 2;
	return (
		<div ref={ref} className="svc-fan" style={{ "--count": items.length } as React.CSSProperties}>
			{items.map((it, i) => {
				const off = i - mid; // -2 … 2
				return (
					<a
						key={it.id}
						href={`#${it.id}`}
						className="svc-fan__print"
						data-cursor="open"
						style={{ "--i": off, "--depth": 1 + (i % 3) * 0.6 } as React.CSSProperties}
					>
						<MediaImage media={it.photo} sizes="(min-width: 768px) 240px, 34vw" className="svc-fan__img" alt="" />
						<span className="svc-fan__label">{it.name}</span>
					</a>
				);
			})}
		</div>
	);
}
