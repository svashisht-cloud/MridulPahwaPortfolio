"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

/**
 * Ties the marquee to scrolling: it speeds up with scroll speed, runs
 * backwards while you scroll up, then eases back to its normal pace. Works on
 * the band's CSS animation through the Web Animations API (playbackRate).
 */
export function MarqueeSpeed() {
	const ref = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		const track = ref.current?.closest(".marquee")?.querySelector<HTMLElement>(".marquee__track");
		if (!track || reducedMotion()) return;
		let lastY = scrollY;
		let rate = 1;
		let dir = 1;
		let raf = 0;
		let lastT = performance.now();
		const tick = () => {
			const anim = track.getAnimations()[0];
			const now = performance.now();
			const dy = scrollY - lastY;
			const dt = Math.max(1, now - lastT);
			lastY = scrollY;
			lastT = now;
			if (dy !== 0) dir = dy > 0 ? 1 : -1;
			const target = dir * (1 + Math.min(6, (Math.abs(dy) / dt) * 4));
			rate += (target - rate) * 0.1;
			// Back to the normal pace (forwards) once scrolling stops.
			if (dy === 0) dir += (1 - dir) * 0.02;
			if (anim && !track.matches(":hover")) anim.playbackRate = rate;
			raf = requestAnimationFrame(tick);
		};
		// Only run while the band is on screen.
		const io = new IntersectionObserver(([e]) => {
			cancelAnimationFrame(raf);
			if (e.isIntersecting) {
				lastY = scrollY;
				lastT = performance.now();
				raf = requestAnimationFrame(tick);
			}
		});
		io.observe(track);
		return () => {
			io.disconnect();
			cancelAnimationFrame(raf);
		};
	}, []);

	return <span ref={ref} hidden />;
}
