"use client";

import { useEffect } from "react";
import { finePointer, reducedMotion } from "./motion";

/** How near the pointer must come (px) for a letter to react. */
const REACH = 170;
/** At the pointer: lift (em), sideways push (em) and tilt (deg). */
const LIFT = 0.16;
const PUSH = 0.07;
const TILT = 9;

interface Letter {
	el: HTMLElement;
	cx: number;
	cy: number;
	on: boolean;
}

/**
 * Makes every `SplitLetters` headline on the page react to the pointer: the
 * letters near it lift, lean away and spring back (CSS transition on
 * `.hl__ch`). One listener for the whole site, mounted in SiteChrome.
 * Letter positions are measured lazily: after a scroll, a resize or a page
 * change, on the next pointer move, and only for headlines on screen.
 * Off on touch screens and with reduced motion.
 */
export function HoverLetters() {
	useEffect(() => {
		if (!finePointer() || reducedMotion()) return;
		const hosts = document.getElementsByClassName("hl");
		let letters: Letter[] = [];
		let measuredFor = -1;
		let dirty = true;
		let raf = 0;
		let x = 0;
		let y = 0;

		const measure = () => {
			for (const l of letters) if (l.on) l.el.style.transform = "";
			letters = [];
			for (const host of hosts) {
				const r = host.getBoundingClientRect();
				if (r.bottom < -REACH || r.top > innerHeight + REACH) continue;
				for (const el of host.querySelectorAll<HTMLElement>(".hl__ch")) {
					const b = el.getBoundingClientRect();
					letters.push({ el, cx: b.left + b.width / 2, cy: b.top + b.height / 2, on: false });
				}
			}
			measuredFor = hosts.length;
			dirty = false;
		};

		const paint = () => {
			raf = 0;
			if (dirty || measuredFor !== hosts.length) measure();
			for (const l of letters) {
				const dx = l.cx - x;
				const dy = l.cy - y;
				const d = Math.hypot(dx, dy);
				if (d >= REACH) {
					if (l.on) {
						l.el.style.transform = "";
						l.on = false;
					}
					continue;
				}
				const k = 1 - d / REACH;
				const e = k * k * (3 - 2 * k); // smoothstep
				const side = Math.sign(dx) || 1;
				l.el.style.transform = `translate(${(side * PUSH * e).toFixed(3)}em, ${(-LIFT * e).toFixed(3)}em) rotate(${(side * TILT * e).toFixed(2)}deg)`;
				l.on = true;
			}
		};

		const onMove = (e: PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			x = e.clientX;
			y = e.clientY;
			if (!raf) raf = requestAnimationFrame(paint);
		};
		const onScroll = () => {
			dirty = true;
		};
		const onLeave = () => {
			x = y = -1e4;
			if (!raf) raf = requestAnimationFrame(paint);
		};

		window.addEventListener("pointermove", onMove, { passive: true });
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		document.documentElement.addEventListener("pointerleave", onLeave);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
			document.documentElement.removeEventListener("pointerleave", onLeave);
			cancelAnimationFrame(raf);
			for (const l of letters) l.el.style.transform = "";
		};
	}, []);

	return null;
}
