import { HOME_INTRO } from "@/lib/site-config";
import { BrushText } from "./BrushText";
import { PillButton } from "./PillButton";

/** "What I do": kicker, a big headline with one brushed word, a paragraph and a link to /services. */
export function HomeIntro() {
	return (
		<div className="home-pitch">
			<div className="glow" data-glow="paper" aria-hidden="true" />
			<div className="home-pitch__body">
				<p className="home-kicker reveal">{HOME_INTRO.kicker}</p>
				<h2 className="home-headline reveal">
					<BrushText text={HOME_INTRO.headline} />
				</h2>
				<p className="home-lede reveal">{HOME_INTRO.body}</p>
				<div className="reveal">
					<PillButton href={HOME_INTRO.cta.href}>{HOME_INTRO.cta.label}</PillButton>
				</div>
			</div>
		</div>
	);
}
