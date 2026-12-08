import { FilmStrip } from "@/components/fx/FilmStrip";
import { HOME_STRIP } from "@/lib/site-config";
import type { StripFrame } from "@/lib/types";
import { BrushText } from "./BrushText";

/** The home film strip: a headline over a draggable contact sheet of featured work. */
export function HomeStrip({ frames }: { frames: StripFrame[] }) {
	return (
		<div className="home-strip">
			<div className="home-strip__head">
				<p className="home-kicker reveal">{HOME_STRIP.kicker}</p>
				<h2 className="home-headline reveal">
					<BrushText text={HOME_STRIP.headline} />
				</h2>
				<p className="home-strip__hint reveal" aria-hidden="true">
					← {HOME_STRIP.hint} →
				</p>
			</div>
			<FilmStrip frames={frames} />
		</div>
	);
}
