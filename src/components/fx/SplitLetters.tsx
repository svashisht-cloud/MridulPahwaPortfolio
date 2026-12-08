/**
 * Text split into letters for the hover effect (`HoverLetters`): each word
 * is a nowrap box of letter boxes, so lines still break between words.
 * Screen readers get the plain text once; the letters are hidden from them.
 * Works in server components (no hooks).
 */
export function SplitLetters({ text }: { text: string }) {
	const words = text.split(/(\s+)/);
	return (
		<>
			<span className="sr-only">{text}</span>
			<span className="hl" aria-hidden="true">
				{words.map((w, i) =>
					/^\s+$/.test(w) ? (
						" "
					) : w ? (
						<span key={i} className="hl__w">
							{[...w].map((ch, j) => (
								<span key={j} className="hl__ch">
									{ch}
								</span>
							))}
						</span>
					) : null,
				)}
			</span>
		</>
	);
}
