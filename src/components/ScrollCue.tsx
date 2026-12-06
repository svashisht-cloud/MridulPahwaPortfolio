"use client";

import { useSmoothScroll } from "./SmoothScroll";

/** "SCROLL" + chevron at the bottom of the first home slide; glides to the next one. */
export function ScrollCue({ target }: { target: string }) {
	const { scrollTo } = useSmoothScroll();
	return (
		<a
			href={target}
			className="scroll-cue"
			onClick={(e) => {
				e.preventDefault();
				// Sticky slides all sit at top 0, so scroll by one screen instead of to the element.
				scrollTo(window.innerHeight);
			}}
		>
			<span>Scroll</span>
			<svg viewBox="0 0 40 16" width="40" height="16" aria-hidden="true">
				<path d="M1 1l19 13L39 1" fill="none" stroke="currentColor" strokeWidth="1.5" />
			</svg>
		</a>
	);
}
