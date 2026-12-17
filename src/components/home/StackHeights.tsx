"use client";

import { useEffect } from "react";

/**
 * Keeps the home stack's layers measured and light. Renders nothing.
 *
 * - `--h` (each `.stack__item`'s height) stays current as fonts load and the
 *   window resizes; CSS turns it into the sticky offset. STACK_SCRIPT sets the
 *   first values before hydration.
 * - `data-passed` marks layers that are fully covered and at least one screen
 *   behind; CSS unpins them, so they scroll away. Pinned, every earlier layer
 *   would stay in the viewport under the current one, and by the last sections
 *   the browser runs out of GPU memory and leaves blocks of the page undrawn.
 *   The one-screen margin means a layer is pinned again well before it shows.
 */
export function StackHeights() {
	useEffect(() => {
		const stack = document.querySelector<HTMLElement>(".stack");
		const items = Array.from(document.querySelectorAll<HTMLElement>(".stack__item"));
		if (!stack || items.length === 0) return;

		/** Scroll position from which each layer can be unpinned. */
		let passedAt: number[] = [];
		const update = () => {
			const y = window.scrollY;
			items.forEach((el, i) => {
				const passed = y >= passedAt[i];
				if (el.hasAttribute("data-passed") !== passed) el.toggleAttribute("data-passed", passed);
			});
		};
		// Sticky layers' rects move, so positions come from the flow: each layer ends where the next one starts.
		const measure = () => {
			const heights = items.map((el) => el.offsetHeight);
			let end = stack.getBoundingClientRect().top + window.scrollY;
			passedAt = heights.map((h) => (end += h) + window.innerHeight);
			items.forEach((el, i) => el.style.setProperty("--h", `${heights[i]}px`));
			update();
		};

		measure();
		const ro = new ResizeObserver(measure);
		for (const el of items) ro.observe(el);
		window.addEventListener("resize", measure);
		window.addEventListener("scroll", update, { passive: true });
		return () => {
			ro.disconnect();
			window.removeEventListener("resize", measure);
			window.removeEventListener("scroll", update);
			for (const el of items) el.removeAttribute("data-passed");
		};
	}, []);
	return null;
}
