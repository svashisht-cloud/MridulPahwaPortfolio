"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FULL_BLEED_SIZES, videoUrl } from "@/lib/images";
import { MRIDUL_PHOTO } from "@/lib/site-config";
import type { HomeVideo as HomeVideoSetting } from "@/lib/types";
import { MediaImage } from "../MediaImage";
import { BrushText } from "./BrushText";

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
	const mq = matchMedia(REDUCED);
	mq.addEventListener("change", cb);
	return () => mq.removeEventListener("change", cb);
};

/**
 * The video section under the home hero (the `home_video` setting): one screen
 * of silent, looping video over its still frame. The file loads only when the
 * section is near the screen, and plays only while it shows on at least a
 * quarter of the screen (not covered by the next section).
 * With reduced motion it stays on the still frame until the visitor presses
 * Play. A sound button shows when the admin marked the clip as having sound.
 * Optional words sit bottom-left over a dark gradient, so they read over any
 * video: the caption (small mono line), a headline (`*word*` brushed) and a sentence.
 */
export function HomeVideo({ video }: { video: HomeVideoSetting }) {
	const ref = useRef<HTMLVideoElement>(null);
	const [visible, setVisible] = useState(false);
	const [ready, setReady] = useState(false);
	const [muted, setMuted] = useState(true);
	// Under reduced motion nothing plays by itself; the visitor's Play sets this.
	const [wanted, setWanted] = useState<boolean | null>(null);
	const still = useSyncExternalStore(subscribeReduced, () => matchMedia(REDUCED).matches, () => false);

	// Load the file when the section comes near.
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const near = new IntersectionObserver(
			([e]) => {
				if (e.isIntersecting && !el.src) {
					el.src = videoUrl(video.video.r2Key);
					near.disconnect();
				}
			},
			{ rootMargin: "100% 0px" },
		);
		near.observe(el);
		return () => near.disconnect();
	}, [video.video.r2Key]);

	// Play while it shows. The home sections are sticky: once the next one slides
	// over this one it is still "in the viewport", just covered, so watch that too.
	useEffect(() => {
		const layer = ref.current?.closest(".stack__item") ?? ref.current;
		if (!layer) return;
		const next = layer.nextElementSibling?.matches(".stack__item") ? layer.nextElementSibling : null;
		let frame = 0;
		const check = () => {
			frame = 0;
			const h = window.innerHeight;
			const own = layer.getBoundingClientRect();
			const coveredFrom = next ? next.getBoundingClientRect().top : Infinity;
			// At least a quarter of the screen shows it: arrived from below, not yet covered from below.
			setVisible(own.top < h * 0.75 && own.bottom > h * 0.25 && coveredFrom > h * 0.25);
		};
		const onScroll = () => {
			if (!frame) frame = requestAnimationFrame(check);
		};
		check();
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, []);

	const playing = visible && (still ? wanted === true : wanted !== false);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		if (!playing) {
			el.pause();
			return;
		}
		start(el);
	}, [playing]);

	/** Plays; if the browser refuses sound (no fresh tap), carries on silently rather than stopping. */
	function start(el: HTMLVideoElement) {
		el.play().catch(() => {
			if (el.muted) return;
			el.muted = true;
			setMuted(true);
			el.play().catch(() => {});
		});
	}

	const poster = {
		...MRIDUL_PHOTO,
		id: `home-video-${video.poster.r2Key}`,
		r2Key: video.poster.r2Key,
		width: video.poster.width,
		height: video.poster.height,
		alt: "",
	};

	return (
		<div className="home-video" data-ready={ready || undefined} data-playing={playing || undefined}>
			<MediaImage media={poster} sizes={FULL_BLEED_SIZES} className="home-video__poster" alt="" />
			<video
				ref={ref}
				className="home-video__video"
				width={video.video.width}
				height={video.video.height}
				muted
				loop
				playsInline
				preload="none"
				aria-label={video.heading.replace(/\*/g, "") || video.caption || "Showreel"}
				onPlaying={() => setReady(true)}
			/>
			<div className="home-video__scrim" aria-hidden="true" />
			{(video.caption || video.heading || video.text) && (
				<div className="home-video__copy" data-has-text={video.heading || video.text ? "" : undefined}>
					{video.caption && <p className="home-video__caption">{video.caption}</p>}
					{video.heading && (
						<h2 className="home-video__heading">
							<BrushText text={video.heading} />
						</h2>
					)}
					{video.text && <p className="home-video__text">{video.text}</p>}
				</div>
			)}
			<div className="home-video__controls">
				{still && (
					<button type="button" className="home-video__btn" onClick={() => setWanted(!playing)} aria-pressed={playing}>
						{playing ? "Pause" : "Play"}
					</button>
				)}
				{video.sound && (
					<button
						type="button"
						className="home-video__btn"
						data-magnetic
						aria-pressed={!muted}
						aria-label={muted ? "Turn the sound on" : "Turn the sound off"}
						onClick={() => {
							const el = ref.current;
							if (!el) return;
							// Set on the element inside the tap itself: browsers allow sound only from a user's gesture.
							el.muted = !muted;
							setMuted(!muted);
							if (muted) {
								// Turning the sound on is a request to hear it: play even under reduced motion.
								setWanted(true);
								start(el);
							}
						}}
					>
						<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
							<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
							{muted ? (
								<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
							) : (
								<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
							)}
						</svg>
						<span>{muted ? "Sound on" : "Sound off"}</span>
					</button>
				)}
			</div>
		</div>
	);
}
