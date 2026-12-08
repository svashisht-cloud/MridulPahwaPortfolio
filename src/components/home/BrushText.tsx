import { Fragment } from "react";

/**
 * Renders a headline where `*word*` marks the hand-brushed accent word(s),
 * e.g. "Photos that let you *relive* the day". The brush words draw in with
 * a marker-stroke wipe (CSS, `.brush`).
 */
export function BrushText({ text }: { text: string }) {
	return (
		<>
			{text.split(/(\*[^*]+\*)/).map((part, i) =>
				part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
					<span key={i} className="brush">
						{part.slice(1, -1)}
					</span>
				) : (
					<Fragment key={i}>{part}</Fragment>
				),
			)}
		</>
	);
}
