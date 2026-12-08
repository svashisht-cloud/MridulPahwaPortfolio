"use client";

import { useEffect } from "react";

/**
 * Keeps `--h` (each `.stack__item`'s height) current as fonts load and the
 * window resizes; CSS turns it into the sticky offset. STACK_SCRIPT sets the
 * first values before hydration. One ResizeObserver, no scroll listeners.
 * Renders nothing.
 */
export function StackHeights() {
	useEffect(() => {
		const items = Array.from(document.querySelectorAll<HTMLElement>(".stack__item"));
		if (items.length === 0) return;
		const ro = new ResizeObserver((entries) => {
			for (const e of entries) {
				const el = e.target as HTMLElement;
				el.style.setProperty("--h", `${el.offsetHeight}px`);
			}
		});
		for (const el of items) ro.observe(el);
		return () => ro.disconnect();
	}, []);
	return null;
}
