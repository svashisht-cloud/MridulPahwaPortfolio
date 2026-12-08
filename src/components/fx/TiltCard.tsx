"use client";

import { useRef } from "react";
import { finePointer, reducedMotion } from "./motion";

/**
 * Leans its child toward the cursor (up to `max` degrees) with a soft glare
 * that follows it. Mouse and trackpad only, and still under reduced motion.
 * Writes CSS variables (--rx, --ry, --gx, --gy) that `.tilt` styles read.
 */
export function TiltCard({ children, className = "", max = 6 }: { children: React.ReactNode; className?: string; max?: number }) {
	const ref = useRef<HTMLDivElement>(null);
	const raf = useRef(0);

	const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
		const el = ref.current;
		if (!el || e.pointerType !== "mouse" || !finePointer() || reducedMotion()) return;
		const r = el.getBoundingClientRect();
		const px = (e.clientX - r.left) / r.width;
		const py = (e.clientY - r.top) / r.height;
		cancelAnimationFrame(raf.current);
		raf.current = requestAnimationFrame(() => {
			el.style.setProperty("--rx", `${(0.5 - py) * max * 2}deg`);
			el.style.setProperty("--ry", `${(px - 0.5) * max * 2}deg`);
			el.style.setProperty("--gx", `${px * 100}%`);
			el.style.setProperty("--gy", `${py * 100}%`);
			el.dataset.tilting = "";
		});
	};
	const onLeave = () => {
		const el = ref.current;
		if (!el) return;
		cancelAnimationFrame(raf.current);
		el.style.setProperty("--rx", "0deg");
		el.style.setProperty("--ry", "0deg");
		delete el.dataset.tilting;
	};

	return (
		<div ref={ref} className={`tilt ${className}`} onPointerMove={onMove} onPointerLeave={onLeave}>
			{children}
			<span className="tilt__glare" aria-hidden="true" />
		</div>
	);
}
