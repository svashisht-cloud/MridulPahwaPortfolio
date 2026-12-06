"use client";

import { useState } from "react";

/** Click-to-load YouTube: shows the thumbnail; loads the nocookie player only on click. */
export function YouTubeFacade({ youtubeId, title }: { youtubeId: string; title: string | null }) {
	const [active, setActive] = useState(false);
	const label = title ?? "Video";

	return (
		<div className="media-video">
			{active ? (
				<iframe
					src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
					title={label}
					allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
					allowFullScreen
				/>
			) : (
				<button type="button" className="media-video__facade" onClick={() => setActive(true)} aria-label={`Play: ${label}`}>
					<img
						src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
						alt=""
						width={480}
						height={360}
						loading="lazy"
						decoding="async"
					/>
					<span className="media-video__play" aria-hidden="true">
						<svg viewBox="0 0 68 48" width="68" height="48">
							<path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="rgba(0,0,0,.75)" />
							<path d="M45 24 27 14v20z" fill="#fff" />
						</svg>
					</span>
				</button>
			)}
		</div>
	);
}
