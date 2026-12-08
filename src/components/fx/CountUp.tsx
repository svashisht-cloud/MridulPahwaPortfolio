"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

/** "150+" -> {prefix: "", n: 150, suffix: "+"}; values without a number stay as text. */
export function splitNumber(value: string): { prefix: string; n: number; suffix: string; decimals: number } | null {
	const m = /^(\D*?)(\d+(?:[.,]\d+)?)(.*)$/.exec(value);
	if (!m) return null;
	const raw = m[2].replace(",", ".");
	return {
		prefix: m[1],
		n: Number(raw),
		suffix: m[3],
		decimals: raw.includes(".") ? raw.split(".")[1].length : 0,
	};
}

/**
 * A number that counts up from zero the first time it scrolls into view. The
 * server HTML holds the final value (for search engines, no-JS and reduced
 * motion); the count only runs in the browser.
 */
export function CountUp({ value, duration = 1400 }: { value: string; duration?: number }) {
	const ref = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		const el = ref.current;
		const parts = splitNumber(value);
		if (!el || !parts || reducedMotion()) return;
		const render = (n: number) => {
			el.textContent = `${parts.prefix}${n.toFixed(parts.decimals)}${parts.suffix}`;
		};
		let raf = 0;
		const io = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				io.disconnect();
				const start = performance.now();
				const tick = (now: number) => {
					const t = Math.min(1, (now - start) / duration);
					render(parts.n * (1 - Math.pow(1 - t, 3))); // ease-out cubic
					if (t < 1) raf = requestAnimationFrame(tick);
				};
				raf = requestAnimationFrame(tick);
			},
			{ threshold: 0.6 },
		);
		// Below the fold: show 0 until it arrives. Already visible: count right away.
		if (el.getBoundingClientRect().top > innerHeight) render(0);
		io.observe(el);
		return () => {
			io.disconnect();
			cancelAnimationFrame(raf);
		};
	}, [value, duration]);

	return <span ref={ref}>{value}</span>;
}
