"use client";

import { useEffect, useRef } from "react";
import { finePointer, reducedMotion } from "./motion";

/** Raleway's loaded weights (next/font, layout.tsx): a letter steps through these as the cursor nears. */
const WEIGHTS = [300, 400, 500, 700];
/** How near the cursor must come (px) for a letter to start thickening. */
const REACH = 220;

/**
 * The footer signature's letters, as <tspan>s that get heavier as the cursor
 * passes (the parent <text> keeps its textLength, so the name stays full
 * width). Listens on the whole footer. Plain letters on touch screens and
 * under reduced motion.
 */
export function SignatureName({ name }: { name: string }) {
	const ref = useRef<SVGTSpanElement>(null);

	useEffect(() => {
		const first = ref.current;
		const footer = first?.closest("footer");
		if (!first || !footer || !finePointer() || reducedMotion()) return;
		const spans = [...(first.parentElement?.querySelectorAll<SVGTSpanElement>("tspan") ?? [])];
		let raf = 0;
		let x = 0;
		let y = 0;
		const paint = () => {
			raf = 0;
			for (const s of spans) {
				const b = s.getBoundingClientRect();
				const d = Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2));
				const k = Math.max(0, 1 - d / REACH);
				s.style.fontWeight = String(WEIGHTS[Math.min(WEIGHTS.length - 1, Math.round(k * (WEIGHTS.length - 1)))]);
			}
		};
		const onMove = (e: PointerEvent) => {
			x = e.clientX;
			y = e.clientY;
			if (!raf) raf = requestAnimationFrame(paint);
		};
		const onLeave = () => {
			cancelAnimationFrame(raf);
			raf = 0;
			for (const s of spans) s.style.fontWeight = "";
		};
		footer.addEventListener("pointermove", onMove, { passive: true });
		footer.addEventListener("pointerleave", onLeave);
		return () => {
			footer.removeEventListener("pointermove", onMove);
			footer.removeEventListener("pointerleave", onLeave);
			cancelAnimationFrame(raf);
		};
	}, []);

	return (
		<>
			{[...name].map((ch, i) => (
				<tspan key={i} ref={i === 0 ? ref : undefined} className="sig-letter">
					{ch}
				</tspan>
			))}
		</>
	);
}
