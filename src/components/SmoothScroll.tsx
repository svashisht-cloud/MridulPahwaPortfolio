"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SCROLL_CONFIG } from "@/lib/scroll-config";

interface ScrollControls {
	/** Freeze page scroll (e.g. while the lightbox is open). */
	stop: () => void;
	/** Resume page scroll. */
	start: () => void;
	/** Scroll to a position or element; smooth via Lenis, instant under reduced motion. */
	scrollTo: (target: number | string | HTMLElement) => void;
	/** The live Lenis instance, or null when reduced motion uses native scroll. */
	lenis: Lenis | null;
}

const ScrollContext = createContext<ScrollControls | null>(null);

const REDUCED = "(prefers-reduced-motion: reduce)";

export function SmoothScroll({ children }: { children: React.ReactNode }) {
	const [lenis, setLenis] = useState<Lenis | null>(null);
	const nativeLock = useRef(false);
	const pathname = usePathname();
	const firstPath = useRef(true);
	const popped = useRef(false);

	// Back and forward keep their position: remember that the next path change came from history.
	useEffect(() => {
		const onPop = () => {
			popped.current = true;
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, []);

	// Every new page starts at the top, wherever the last one was scrolled to.
	// Next only scrolls when the new page's top is off screen, and Lenis keeps
	// easing toward its old target, so a short page could open on the footer.
	// A #hash link is left to the anchor scroll.
	useLayoutEffect(() => {
		if (firstPath.current) {
			firstPath.current = false;
			return;
		}
		if (popped.current) {
			popped.current = false;
			return;
		}
		if (location.hash) return;
		lenis?.scrollTo(0, { immediate: true, force: true });
		window.scrollTo(0, 0);
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only on a page change
	}, [pathname]);

	// A refresh starts at the top. Marking the current history entry "manual" as the
	// page unloads stops the browser restoring its scroll on reload; back and
	// forward inside the site are unaffected (they don't unload the page).
	useEffect(() => {
		const manual = () => {
			history.scrollRestoration = "manual";
		};
		window.addEventListener("pagehide", manual);
		const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
		if (nav?.type === "reload" && !location.hash) window.scrollTo(0, 0);
		return () => window.removeEventListener("pagehide", manual);
	}, []);

	useEffect(() => {
		const mq = window.matchMedia(REDUCED);
		let instance: Lenis | null = null;

		const sync = () => {
			if (mq.matches) {
				instance?.destroy();
				instance = null;
			} else if (!instance) {
				instance = new Lenis(SCROLL_CONFIG);
			}
			setLenis(instance);
		};

		sync();
		mq.addEventListener("change", sync);
		return () => {
			mq.removeEventListener("change", sync);
			instance?.destroy();
		};
	}, []);

	const controls = useMemo<ScrollControls>(
		() => ({
			lenis,
			stop: () => {
				if (lenis) lenis.stop();
				else if (!nativeLock.current) {
					nativeLock.current = true;
					document.documentElement.style.overflow = "hidden";
				}
			},
			start: () => {
				if (lenis) lenis.start();
				else if (nativeLock.current) {
					nativeLock.current = false;
					document.documentElement.style.overflow = "";
				}
			},
			scrollTo: (target) => {
				if (lenis) {
					lenis.scrollTo(target);
					return;
				}
				if (typeof target === "number") window.scrollTo({ top: target });
				else (typeof target === "string" ? document.querySelector(target) : target)?.scrollIntoView();
			},
		}),
		[lenis],
	);

	return <ScrollContext.Provider value={controls}>{children}</ScrollContext.Provider>;
}

export function useSmoothScroll(): ScrollControls {
	const ctx = useContext(ScrollContext);
	if (!ctx) throw new Error("useSmoothScroll must be used inside <SmoothScroll>");
	return ctx;
}
