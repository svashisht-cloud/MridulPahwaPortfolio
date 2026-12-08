import { HOME_PARTNER } from "@/lib/site-config";
import { BrushText } from "./BrushText";
import { PillButton } from "./PillButton";

/** "Partner up": the loudest section, dark type on a sunset gradient, linking to /contact. */
export function PartnerSection() {
	return (
		<div className="home-pitch">
			<div className="glow" data-glow="sunset" aria-hidden="true" />
			<div className="home-pitch__body">
				<p className="home-kicker reveal">{HOME_PARTNER.kicker}</p>
				<h2 className="home-headline reveal">
					<BrushText text={HOME_PARTNER.headline} />
				</h2>
				<p className="home-lede reveal">{HOME_PARTNER.body}</p>
				<div className="reveal">
					<PillButton href={HOME_PARTNER.cta.href}>{HOME_PARTNER.cta.label}</PillButton>
				</div>
			</div>
		</div>
	);
}
