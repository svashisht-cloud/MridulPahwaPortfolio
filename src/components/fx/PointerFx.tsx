"use client";

import { useEffect, useRef } from "react";
import type { CursorStyle } from "@/lib/types";
import { finePointer, reducedMotion } from "./motion";

/** Words for `data-cursor` values; anything else shows as written. */
const LABELS: Record<string, string> = { view: "View project", drag: "Drag", open: "Open" };
/** How far a magnetic element leans toward the pointer, in px. */
const PULL = 8;
/** Link names longer than this are cut short in the readout. */
const MAX_LABEL = 26;
/** How quickly the trailing ring catches up with the pointer (0–1 per frame). */
const TRAIL = 0.2;

const pad = (n: number) => String(Math.max(0, Math.round(n))).padStart(4, "0");

/** An element's text without its `aria-hidden` parts (RollText and SplitLetters keep decorative copies there). */
function visibleText(el: Element): string {
	let out = "";
	for (const n of el.childNodes) {
		if (n.nodeType === Node.TEXT_NODE) out += n.textContent;
		else if (n instanceof Element && n.getAttribute("aria-hidden") !== "true") out += visibleText(n);
	}
	return out;
}

/** What the readout says over a link: its aria-label, else its text, in one short line. */
function linkName(el: Element): string {
	const text = (el.getAttribute("aria-label") || visibleText(el)).replace(/\s+/g, " ").trim();
	return text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}…` : text;
}

/**
 * The site's pointer effects, for a mouse or trackpad with motion allowed.
 * The style comes from the `cursor` setting (admin → Site settings):
 * - `viewfinder`: a camera's focus frame: a circle on the pointer and four
 *   corner brackets easing after it; they tighten ("focus lock") over a link.
 * - `crosshair`: two hairlines across the screen meet at the pointer, with its
 *   coordinates in mono type beside it.
 * - `ring`: a small dot on the pointer and a ring that trails it.
 * - `blob`: one inverting disc.
 * - `classic`: the system cursor (only the magnetic buttons stay).
 * In all but classic, over `data-cursor="view|drag|open"` or a link the
 * cursor shows that word or the link's name, and it hides over
 * text fields. `data-magnetic` elements lean toward the pointer in every style.
 * Nothing runs on touch screens or with reduced motion.
 */
export function PointerFx({ style = "viewfinder" }: { style?: CursorStyle }) {
	const h = useRef<HTMLDivElement>(null);
	const v = useRef<HTMLDivElement>(null);
	const dot = useRef<HTMLDivElement>(null);
	const ring = useRef<HTMLDivElement>(null);
	const frame = useRef<HTMLDivElement>(null);
	const tag = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const hl = h.current;
		const vl = v.current;
		const d = dot.current;
		const r = ring.current;
		const t = tag.current;
		const f = frame.current;
		if (!hl || !vl || !d || !r || !t || !f || !finePointer() || reducedMotion()) return;
		const root = document.documentElement;
		const drawn = style !== "classic";
		if (drawn) root.classList.add("fx-cursor");

		let magnet: HTMLElement | null = null;
		let shown = "";
		let raf = 0;
		let x = -100;
		let y = -100;
		let rx = x;
		let ry = y;
		let target: Element | null = null;
		const release = () => {
			if (magnet) magnet.style.transform = "";
			magnet = null;
		};

		const paint = () => {
			raf = 0;
			const m = target?.closest<HTMLElement>("[data-magnetic]") ?? null;
			if (m !== magnet) release();
			if (m) {
				magnet = m;
				const b = m.getBoundingClientRect();
				const dx = (x - (b.left + b.width / 2)) / (b.width / 2);
				const dy = (y - (b.top + b.height / 2)) / (b.height / 2);
				m.style.transform = `translate3d(${dx * PULL}px, ${dy * PULL}px, 0)`;
			}
			if (!drawn) return;

			const field = target?.closest("input, textarea, select, [contenteditable], iframe");
			const tagged = target?.closest<HTMLElement>("[data-cursor]");
			const link = target?.closest("a, button, [role='button'], summary");
			root.dataset.cursorState = field ? "hidden" : tagged || link ? "label" : "";
			const label = tagged ? (LABELS[tagged.dataset.cursor!] ?? tagged.dataset.cursor!) : link ? linkName(link) : "";

			if (style === "crosshair") {
				hl.style.transform = `translate3d(0, ${y}px, 0)`;
				vl.style.transform = `translate3d(${x}px, 0, 0)`;
				// Keep the readout on screen: flip it to the other side near the right and bottom edges.
				const flipX = x > innerWidth - 220 ? "calc(-100% - 14px)" : "14px";
				const flipY = y > innerHeight - 60 ? "calc(-100% - 10px)" : "10px";
				t.style.transform = `translate3d(${x}px, ${y}px, 0) translate(${flipX}, ${flipY})`;
				const text = label || `X ${pad(x)}\nY ${pad(y)}`;
				if (text !== shown) t.textContent = shown = text;
				return;
			}

			if (style === "viewfinder") {
				// The circle sits on the pointer; the brackets ease after it, the label under them.
				r.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
				rx += (x - rx) * TRAIL;
				ry += (y - ry) * TRAIL;
				f.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
				t.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, 34px)`;
				if (label !== shown) t.textContent = shown = label;
				if (Math.abs(x - rx) + Math.abs(y - ry) > 0.3) raf = requestAnimationFrame(paint);
				return;
			}

			// Ring and blob: the dot sits on the pointer, the ring eases after it,
			// and the label is centred in the ring (which grows to hold it).
			d.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
			const lag = style === "ring" ? TRAIL : 0.35;
			rx += (x - rx) * lag;
			ry += (y - ry) * lag;
			r.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
			t.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
			if (label !== shown) t.textContent = shown = label;
			if (Math.abs(x - rx) + Math.abs(y - ry) > 0.3) raf = requestAnimationFrame(paint);
		};

		const onMove = (e: PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			if (x < 0) {
				rx = e.clientX;
				ry = e.clientY;
			}
			x = e.clientX;
			y = e.clientY;
			target = e.target instanceof Element ? e.target : null;
			if (!raf) raf = requestAnimationFrame(paint);
		};
		// Scrolling moves the page under a still pointer: re-read what it is over.
		const onScroll = () => {
			if (x < 0) return;
			target = document.elementFromPoint(x, y);
			if (!raf) raf = requestAnimationFrame(paint);
		};
		const onLeave = () => {
			root.dataset.cursorState = "hidden";
			release();
		};
		const onDown = () => root.setAttribute("data-cursor-down", "");
		const onUp = () => root.removeAttribute("data-cursor-down");

		window.addEventListener("pointermove", onMove, { passive: true });
		window.addEventListener("scroll", onScroll, { passive: true });
		document.addEventListener("pointerleave", onLeave);
		window.addEventListener("pointerdown", onDown);
		window.addEventListener("pointerup", onUp);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("scroll", onScroll);
			document.removeEventListener("pointerleave", onLeave);
			window.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointerup", onUp);
			cancelAnimationFrame(raf);
			release();
			root.classList.remove("fx-cursor");
			delete root.dataset.cursorState;
			root.removeAttribute("data-cursor-down");
		};
	}, [style]);

	return (
		<div className="fx-pointer" data-style={style} aria-hidden="true">
			<div ref={h} className="fx-pointer__h" />
			<div ref={v} className="fx-pointer__v" />
			<div ref={ring} className="fx-pointer__ring" />
			<div ref={frame} className="fx-pointer__frame">
				<span />
				<span />
				<span />
				<span />
			</div>
			<div ref={dot} className="fx-pointer__dot" />
			<div ref={tag} className="fx-pointer__tag" />
		</div>
	);
}
