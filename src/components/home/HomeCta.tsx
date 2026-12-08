import { HOME_CTA } from "@/lib/site-config";
import { PillButton } from "./PillButton";

/** How long each word shows, including the roll to the next one. */
const STEP_SECONDS = 1.4;
/** The roll's share of each step. */
const ROLL = 0.3;

/**
 * Closing band: "Ready for your next ___?" The last word rolls to the next
 * one every STEP_SECONDS, looping forever (time-based, not tied to scroll).
 * The first word is repeated at the end so the loop is seamless. Screen
 * readers get one static sentence; reduced motion shows the last word, still.
 * The keyframes depend on the word count, so they are generated here.
 */
export function HomeCta() {
	const words = HOME_CTA.words;
	const last = words[words.length - 1];
	return (
		<div className="home-cta">
			<style>{ctaKeyframes(words.length)}</style>
			<p className="home-cta__line">
				<span className="sr-only">
					{HOME_CTA.lead} {last}?
				</span>
				<span aria-hidden="true">
					{HOME_CTA.lead}{" "}
					<span
						className="home-cta__slot"
						style={{ "--last": words.length - 1, "--cta-duration": `${words.length * STEP_SECONDS}s` } as React.CSSProperties}
					>
						<span className="home-cta__words">
							{[...words, words[0]].map((w, i) => (
								<span key={i} className="home-cta__word">
									{w}?
								</span>
							))}
						</span>
					</span>
				</span>
			</p>
			<PillButton href={HOME_CTA.cta.href} tone="ink">
				{HOME_CTA.cta.label}
			</PillButton>
		</div>
	);
}

/** One loop over `count` words: hold each, roll up one line, and end on the repeated first word. */
export function ctaKeyframes(count: number): string {
	if (count < 2) return "";
	const span = 100 / count;
	const pct = (n: number) => `${Number(n.toFixed(2))}%`;
	const y = (i: number) => `{transform:translateY(calc(${-i} * var(--slot-h)))}`;
	const steps = [];
	for (let i = 0; i < count; i++) steps.push(`${pct(i * span)},${pct((i + 1 - ROLL) * span)}${y(i)}`);
	steps.push(`100%${y(count)}`);
	return `@keyframes cta-roll{${steps.join("")}}`;
}
