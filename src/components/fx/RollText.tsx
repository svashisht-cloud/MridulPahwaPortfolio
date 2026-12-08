/**
 * Text whose letters roll up, one after another, to an identical copy when
 * its link is hovered (CSS: `.roll` in globals.css). Screen readers get the
 * plain text once; both lettered rows are hidden from them.
 */
export function RollText({ children }: { children: string }) {
	const letters = (key: string) =>
		[...children].map((ch, i) => (
			<span key={key + i} className="roll__ch" style={{ "--i": i } as React.CSSProperties}>
				{ch === " " ? " " : ch}
			</span>
		));
	return (
		<span className="roll">
			<span className="sr-only">{children}</span>
			<span className="roll__row" aria-hidden="true">
				{letters("a")}
			</span>
			<span className="roll__row roll__row--copy" aria-hidden="true">
				{letters("b")}
			</span>
		</span>
	);
}
