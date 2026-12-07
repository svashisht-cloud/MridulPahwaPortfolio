/**
 * A band of words scrolling right to left, forever (pure CSS). Screen readers
 * get the list once; the moving copies are hidden from them. Each group holds
 * the list twice so it is always wider than the screen; the track holds two
 * groups and moves by exactly one, so the loop is seamless.
 */
export function Marquee({ items, label, id }: { items: readonly string[]; label: string; id?: string }) {
	const group = [...items, ...items];
	return (
		<section id={id} className="marquee" aria-label={label}>
			<ul className="sr-only">
				{items.map((t) => (
					<li key={t}>{t}</li>
				))}
			</ul>
			<div className="marquee__track" aria-hidden="true">
				{[0, 1].map((copy) => (
					<div key={copy} className="marquee__group">
						{group.map((t, i) => (
							<span key={i} className="marquee__item" data-repeat={i >= items.length || undefined}>
								{t}
								<span className="marquee__sep">{"//"}</span>
							</span>
						))}
					</div>
				))}
			</div>
		</section>
	);
}
