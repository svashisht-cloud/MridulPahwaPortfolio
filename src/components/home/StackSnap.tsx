"use client";

import { useEffect } from "react";
import { useSmoothScroll } from "@/components/SmoothScroll";
import { STACK_SNAP } from "@/lib/scroll-config";

/**
 * Makes the home stack a little sticky: when the wheel stops near a section's
 * resting position, Lenis eases it the rest of the way (proximity snap).
 *
 * Layers are `position: sticky`, so their rects move; the resting positions
 * come from the flow instead: each layer starts where the previous ones end.
 * A layer taller than the screen gets two points, its top and its end (where it
 * sticks by its bottom edge), so reading through its middle is never pulled.
 *
 * Only with a fine pointer and Lenis (no reduced motion): touch keeps its
 * native momentum. Renders nothing; recomputes when a layer resizes.
 */
export function StackSnap() {
	const { lenis } = useSmoothScroll();

	useEffect(() => {
		if (!lenis || !window.matchMedia("(pointer: fine)").matches) return;
		const stack = document.querySelector<HTMLElement>(".stack");
		const items = Array.from(document.querySelectorAll<HTMLElement>(".stack__item"));
		if (!stack || items.length === 0) return;

		let cancelled = false;
		let snap: import("lenis/snap").default | null = null;
		let removers: (() => void)[] = [];

		const rebuild = () => {
			if (!snap) return;
			for (const r of removers) r();
			const vh = window.innerHeight;
			const points = new Set<number>();
			let top = stack.getBoundingClientRect().top + window.scrollY;
			for (const el of items) {
				const h = el.offsetHeight;
				points.add(Math.round(top));
				if (h > vh + 2) points.add(Math.round(top + h - vh));
				top += h;
			}
			removers = [...points].map((p) => snap!.add(p));
		};

		const ro = new ResizeObserver(() => rebuild());
		import("lenis/snap").then(({ default: Snap }) => {
			if (cancelled) return;
			snap = new Snap(lenis, { type: "proximity", ...STACK_SNAP });
			rebuild();
			for (const el of items) ro.observe(el);
		});

		return () => {
			cancelled = true;
			ro.disconnect();
			snap?.destroy();
		};
	}, [lenis]);

	return null;
}
