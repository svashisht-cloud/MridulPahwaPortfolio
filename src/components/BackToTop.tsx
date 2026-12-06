"use client";

import { BACK_TO_TOP_AT } from "@/lib/scroll-config";
import { useSmoothScroll } from "./SmoothScroll";
import { useScrolledPast } from "./useScrolledPast";

export function BackToTop() {
	const visible = useScrolledPast(BACK_TO_TOP_AT);
	const { scrollTo } = useSmoothScroll();
	return (
		<button
			type="button"
			className="back-to-top"
			data-visible={visible || undefined}
			aria-label="Back to top"
			tabIndex={visible ? 0 : -1}
			aria-hidden={!visible}
			onClick={() => scrollTo(0)}
		>
			<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
				<path d="M12 5l-7 7m7-7l7 7M12 5v14" fill="none" stroke="currentColor" strokeWidth="1.5" />
			</svg>
		</button>
	);
}
