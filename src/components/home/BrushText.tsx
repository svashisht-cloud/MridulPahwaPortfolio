import { Fragment } from "react";
import { SplitLetters } from "@/components/fx/SplitLetters";

/**
 * Renders a headline where `*word*` marks the hand-brushed accent word(s),
 * e.g. "Photos that let you *relive* the day". The brush words draw in with
 * a marker-stroke wipe (CSS, `.brush`). Letters are split so they react to
 * the pointer (`HoverLetters`).
 */
export function BrushText({ text }: { text: string }) {
	return (
		<>
			{text.split(/(\*[^*]+\*)/).map((part, i) =>
				part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
					<span key={i} className="brush">
						<SplitLetters text={part.slice(1, -1)} />
					</span>
				) : part ? (
					<Fragment key={i}>
						<SplitLetters text={part} />
					</Fragment>
				) : null,
			)}
		</>
	);
}
