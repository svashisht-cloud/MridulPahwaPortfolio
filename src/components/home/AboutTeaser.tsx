import { MediaImage } from "@/components/MediaImage";
import { HOME_ME, aboutPhoto } from "@/lib/site-config";
import type { AboutPhoto } from "@/lib/types";
import { BrushText } from "./BrushText";
import { PillButton } from "./PillButton";

/** "Hey! It's me.": Mridul's photo (the `about_photo` setting, else the built-in one) beside a short bio, linking to /about. */
export function AboutTeaser({ photo }: { photo: AboutPhoto | null }) {
	const { media, focus } = aboutPhoto(photo);
	return (
		<div className="home-me">
			<div className="home-me__photo" style={{ "--focus": focus } as React.CSSProperties}>
				<MediaImage media={media} sizes="(min-width: 768px) 45vw, 100vw" className="home-me__img" />
			</div>
			<div className="home-me__text">
				<h2 className="home-me__heading reveal">
					<BrushText text={`*${HOME_ME.greeting}* ${HOME_ME.headline}`} />
				</h2>
				<p className="home-me__body reveal">{HOME_ME.body}</p>
				<div className="reveal">
					<PillButton href={HOME_ME.cta.href} tone="accent">
						{HOME_ME.cta.label}
					</PillButton>
				</div>
			</div>
		</div>
	);
}
