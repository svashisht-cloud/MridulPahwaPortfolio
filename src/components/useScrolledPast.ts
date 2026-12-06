"use client";

import { useEffect, useState } from "react";

/**
 * True once the page is scrolled past `threshold` px. Lenis drives the real
 * window scroll position, so a passive native listener works with or without it.
 */
export function useScrolledPast(threshold: number): boolean {
	const [past, setPast] = useState(false);
	useEffect(() => {
		const update = () => setPast(window.scrollY > threshold);
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, [threshold]);
	return past;
}
