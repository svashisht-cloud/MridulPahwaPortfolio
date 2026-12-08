import { imageUrl } from "@/lib/images";
import type { TrustedContent, TrustedItem } from "@/lib/types";

/** Logos are drawn this tall (CSS); the width comes from each logo's ratio. */
const LOGO_H = 36;
/** More than this many items scroll as a slow marquee; fewer sit in a centred row. */
const MARQUEE_FROM = 7;
/**
 * Each scrolling copy holds the names this many times, so one copy is always
 * wider than the screen; the track moves by exactly one copy, so the loop is
 * seamless with no empty stretch before the names come round again.
 */
const REPEAT = 3;

function Item({ item, hidden = false }: { item: TrustedItem; hidden?: boolean }) {
	const content = item.logo ? (
		<img
			className="trusted__logo"
			src={imageUrl(item.logo.r2Key, 1200)}
			width={Math.round((item.logo.width / item.logo.height) * LOGO_H)}
			height={LOGO_H}
			alt={hidden ? "" : item.name}
			loading="lazy"
			decoding="async"
		/>
	) : (
		<span className="trusted__name">{item.name}</span>
	);
	return item.url && !hidden ? (
		<a className="trusted__item" href={item.url} target="_blank" rel="noopener noreferrer">
			{content}
		</a>
	) : (
		<span className="trusted__item">{content}</span>
	);
}

/**
 * "Trusted by": brands and venues as one-tone logos (a CSS filter evens out
 * their colours; inverted in dark mode), or the name in mono caps when there
 * is no logo. Many items scroll; the moving copy is hidden from screen readers.
 */
export function TrustedStrip({ trusted }: { trusted: TrustedContent }) {
	const { items } = trusted;
	if (items.length === 0) return null;
	const scrolls = items.length >= MARQUEE_FROM;
	return (
		<section className="trusted" aria-label={trusted.heading} data-scroll={scrolls || undefined}>
			<p className="trusted__heading">{trusted.heading}</p>
			<div className="trusted__window">
				<div className="trusted__track">
					<ul className="trusted__row">
						{items.map((it) => (
							<li key={it.id}>
								<Item item={it} />
							</li>
						))}
						{/* The repeats in the first copy are for the eye only. */}
						{scrolls &&
							Array.from({ length: REPEAT - 1 }, (_, r) =>
								items.map((it) => (
									<li key={`${r}-${it.id}`} aria-hidden="true" data-repeat="">
										<Item item={it} hidden />
									</li>
								)),
							)}
					</ul>
					{scrolls && (
						<ul className="trusted__row" aria-hidden="true">
							{Array.from({ length: REPEAT }, (_, r) =>
								items.map((it) => (
									<li key={`${r}-${it.id}`}>
										<Item item={it} hidden />
									</li>
								)),
							)}
						</ul>
					)}
				</div>
			</div>
		</section>
	);
}
