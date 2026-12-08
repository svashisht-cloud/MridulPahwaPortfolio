"use client";

import { useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/MediaImage";
import type { ImageMedia } from "@/lib/types";
import { finePointer, follower, reducedMotion } from "./motion";

/**
 * A photo that floats beside the cursor while one of `items` is active (hover
 * lists on /services and /work). Mouse and trackpad only: on touch screens it
 * renders nothing, so its photos are never downloaded there. With reduced
 * motion it snaps to the cursor instead of trailing it. Decorative.
 */
export function FloatPreview({ items, activeKey }: { items: { key: string; media: ImageMedia }[]; activeKey: string | null }) {
	const ref = useRef<HTMLDivElement>(null);
	const [enabled, setEnabled] = useState(false);

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- depends on the device, known only in the browser
		if (finePointer()) setEnabled(true);
	}, []);

	useEffect(() => {
		const el = ref.current;
		if (!enabled || !el) return;
		const f = follower((x, y) => el.style.setProperty("transform", `translate3d(${x}px, ${y}px, 0)`), reducedMotion() ? 1 : 0.16);
		const onMove = (e: PointerEvent) => f.to(e.clientX, e.clientY);
		window.addEventListener("pointermove", onMove, { passive: true });
		return () => {
			window.removeEventListener("pointermove", onMove);
			f.stop();
		};
	}, [enabled]);

	if (!enabled) return null;
	const on = activeKey !== null && items.some((i) => i.key === activeKey);
	return (
		<div ref={ref} className="float-preview" data-on={on || undefined} aria-hidden="true">
			<div className="float-preview__frame">
				{items.map(({ key, media }) => (
					<span key={key} className="float-preview__slot" data-active={key === activeKey || undefined}>
						<MediaImage media={media} sizes="420px" className="float-preview__img" alt="" />
					</span>
				))}
			</div>
		</div>
	);
}
