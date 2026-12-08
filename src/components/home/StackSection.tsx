/**
 * One layer of the home page's card stack (see `.stack` in globals.css).
 * Each layer is sticky; the next one slides up over it while this one's
 * content drifts up and dims. `index` (1-based) names the scroll timelines
 * that drive that, so it must follow the order on the page.
 */
export function StackSection({
	index,
	tone,
	className,
	children,
	...rest
}: {
	index: number;
	tone: "paper" | "alt" | "sunset" | "terracotta" | "hero";
	className?: string;
	children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "className">) {
	return (
		// suppressHydrationWarning: STACK_SCRIPT sets --h in `style` before React hydrates.
		<section {...rest} suppressHydrationWarning className={`stack__item${className ? ` ${className}` : ""}`} data-stack={index} data-tone={tone}>
			<div className="stack__inner">{children}</div>
			<div className="stack__veil" aria-hidden="true" />
		</section>
	);
}

/**
 * Inline, at the end of the stack: measures each layer's height as soon as the
 * HTML is parsed, so tall layers stick by their bottom edge from the first
 * scroll, not only after hydration (StackHeights takes over from there).
 */
export const STACK_SCRIPT = `document.querySelectorAll(".stack__item").forEach(function(e){e.style.setProperty("--h",e.offsetHeight+"px")})`;
