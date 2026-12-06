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
