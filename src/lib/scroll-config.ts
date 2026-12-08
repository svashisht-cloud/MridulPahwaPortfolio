import type { LenisOptions } from "lenis";

/**
 * All smooth-scroll tuning lives here. Reference feel: timtadder.com, a heavy,
 * inertial, buttery scroll. Lower `lerp` = heavier / longer glide.
 */
export const SCROLL_CONFIG: LenisOptions = {
	lerp: 0.07,
	wheelMultiplier: 0.9,
	smoothWheel: true,
	syncTouch: false, // touch keeps native momentum
	anchors: true, // in-page #links glide through Lenis
	autoRaf: true,
};

/** Scroll distance (px) after which the header condenses. */
export const HEADER_CONDENSE_AT = 100;

/** Scroll distance (px) after which the back-to-top button appears. */
export const BACK_TO_TOP_AT = 600;

/**
 * Home sections "catch" the scroll: once the wheel stops within this distance
 * of a section's resting position, it eases the rest of the way (Lenis Snap,
 * proximity). Farther away, nothing happens, so long sections read freely.
 */
export const STACK_SNAP = {
	/** How close (share of the screen height) counts as "near" a section. */
	distanceThreshold: "28%",
	/** Wait this long after the last wheel event before snapping (ms). */
	debounce: 180,
	/** The settle glide; lower is slower and softer. */
	lerp: 0.09,
} as const;
