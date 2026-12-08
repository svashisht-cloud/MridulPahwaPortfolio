"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSmoothScroll } from "@/components/SmoothScroll";
import { imageUrl } from "@/lib/images";
import type { ImageMedia } from "@/lib/types";

/**
 * Click any photo inside to view it full screen (the 2560 copy). Arrows, swipe
 * and the buttons move between photos; double-click or double-tap zooms (then
 * move or drag to look around); Esc, the close button or Back closes it (it
 * adds a history entry). Page scroll is stopped while it is open.
 */
export function Lightbox({ images, children }: { images: ImageMedia[]; children: React.ReactNode }) {
	const [index, setIndex] = useState<number | null>(null);
	const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
	const scroll = useSmoothScroll();
	const closeRef = useRef<HTMLButtonElement>(null);
	const opener = useRef<HTMLElement | null>(null);
	const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
	const lastTap = useRef(0);
	const open = index !== null;
	const count = images.length;

	const go = useCallback(
		(d: number) => {
			setZoom(null);
			setIndex((i) => (i === null ? i : (i + d + count) % count));
		},
		[count],
	);

	// Only close through history, so Back and the close button behave the same.
	const close = useCallback(() => {
		if (history.state?.lightbox) history.back();
		else setIndex(null);
	}, []);

	const onHostClick = (e: React.MouseEvent) => {
		const img = (e.target as HTMLElement).closest<HTMLImageElement>("img[data-media-id]");
		if (!img) return;
		const i = images.findIndex((m) => m.id === img.dataset.mediaId);
		if (i < 0) return;
		opener.current = img;
		history.pushState({ ...history.state, lightbox: true }, "");
		setZoom(null);
		setIndex(i);
	};

	useEffect(() => {
		if (!open) return;
		scroll?.stop();
		closeRef.current?.focus();
		const onPop = () => setIndex(null);
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") close();
			else if (e.key === "ArrowRight") go(1);
			else if (e.key === "ArrowLeft") go(-1);
		};
		window.addEventListener("popstate", onPop);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("popstate", onPop);
			window.removeEventListener("keydown", onKey);
			scroll?.start();
			opener.current?.focus({ preventScroll: true });
		};
	}, [open, close, go, scroll]);

	// Fetch the neighbours so the next arrow press is instant.
	useEffect(() => {
		if (index === null || count < 2) return;
		for (const d of [1, -1]) new Image().src = imageUrl(images[(index + d + count) % count].r2Key, 2560);
	}, [index, count, images]);

	const toggleZoom = (clientX: number, clientY: number, box: DOMRect) =>
		setZoom((z) =>
			z
				? null
				: {
						x: ((clientX - box.left) / box.width) * 100,
						y: ((clientY - box.top) / box.height) * 100,
					},
		);

	const m = index !== null ? images[index] : null;
	return (
		<>
			<div className="lightbox-host" onClick={onHostClick}>
				{children}
			</div>
			{m && (
				<div className="lightbox" role="dialog" aria-modal="true" aria-label={`Photo ${index! + 1} of ${count}`} data-lenis-prevent>
					<div
						className="lightbox__stage"
						onClick={(e) => e.target === e.currentTarget && close()}
						onPointerDown={(e) => {
							swipe.current = {
								x: e.clientX,
								y: e.clientY,
								t: performance.now(),
							};
						}}
						onPointerUp={(e) => {
							const s = swipe.current;
							swipe.current = null;
							if (!s || zoom) return;
							const dx = e.clientX - s.x;
							if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y) && performance.now() - s.t < 600) go(dx < 0 ? 1 : -1);
						}}
					>
						<img
							key={m.id}
							className="lightbox__img"
							src={imageUrl(m.r2Key, 2560)}
							width={m.width}
							height={m.height}
							alt={m.alt ?? ""}
							draggable={false}
							data-zoomed={zoom ? "" : undefined}
							style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
							onDoubleClick={(e) => toggleZoom(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())}
							onPointerUp={(e) => {
								// Double tap on touch screens (no dblclick there).
								if (e.pointerType === "mouse") return;
								const now = performance.now();
								if (now - lastTap.current < 300) toggleZoom(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
								lastTap.current = now;
							}}
							onPointerMove={(e) => {
								if (!zoom) return;
								const box = e.currentTarget.getBoundingClientRect();
								// Look around: the zoom follows the pointer (a drag on touch).
								if (e.pointerType === "mouse" || e.buttons) {
									const unzoomed = {
										w: box.width / 2,
										h: box.height / 2,
										l: box.left + box.width / 4,
										t: box.top + box.height / 4,
									};
									const x = Math.min(100, Math.max(0, ((e.clientX - unzoomed.l) / unzoomed.w) * 100));
									const y = Math.min(100, Math.max(0, ((e.clientY - unzoomed.t) / unzoomed.h) * 100));
									setZoom({ x, y });
								}
							}}
						/>
					</div>
					<p className="lightbox__count" aria-live="polite">
						{index! + 1} / {count}
					</p>
					<button ref={closeRef} type="button" className="lightbox__btn lightbox__close" onClick={close} aria-label="Close">
						✕
					</button>
					{count > 1 && (
						<>
							<button type="button" className="lightbox__btn lightbox__prev" onClick={() => go(-1)} aria-label="Previous photo">
								←
							</button>
							<button type="button" className="lightbox__btn lightbox__next" onClick={() => go(1)} aria-label="Next photo">
								→
							</button>
						</>
					)}
				</div>
			)}
		</>
	);
}
