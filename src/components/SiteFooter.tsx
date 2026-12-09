import { SignatureName } from "@/components/fx/SignatureName";
import { SITE_CREDIT, whatsappUrl } from "@/lib/site-config";
import type { Settings } from "@/lib/types";

const FOOTER_HEADLINE = "Let's create together.";
const headSplit = FOOTER_HEADLINE.lastIndexOf(" ") + 1;
const headStart = FOOTER_HEADLINE.slice(0, headSplit);
const headLast = FOOTER_HEADLINE.slice(headSplit);

/**
 * Sitewide footer: a booking call-to-action headline (opens Calendly), a bottom
 * row of links, and the name set edge-to-edge as a cropped signature.
 */
export function SiteFooter({ settings }: { settings: Settings }) {
	const wa = whatsappUrl(settings.whatsapp);
	const links = [
		{ label: "Reviews", href: "/reviews", external: false },
		...(settings.contactEmail ? [{ label: "Email", href: `mailto:${settings.contactEmail}`, external: false }] : []),
		...(wa ? [{ label: "WhatsApp", href: wa, external: true }] : []),
		...settings.socials.map((s) => ({ label: s.label, href: s.url, external: true })),
	];
	const ctaHref = settings.calendlyUrl || "/contact";
	const ctaExternal = Boolean(settings.calendlyUrl);

	return (
		<footer className="site-footer">
			<div className="site-footer__inner">
				<a
					className="site-footer__cta"
					data-magnetic
					data-cursor="Book a call"
					href={ctaHref}
					{...(ctaExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
				>
					<span className="site-footer__eyebrow">Book a 20-min call</span>
					<span className="site-footer__headline">
						{headStart}
						{/* Last word + arrow never break apart. */}
						<span className="whitespace-nowrap">
							{headLast}
							<svg className="site-footer__arrow" viewBox="0 0 48 48" aria-hidden="true">
								<path d="M10 38L38 10M16 10h22v22" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
							</svg>
						</span>
					</span>
				</a>

				<div className="site-footer__bar">
					<p className="site-footer__copy">
						<span>
							© {new Date().getFullYear()} {settings.siteName}
						</span>
						{/* For the site owner; Cloudflare Access asks for the login. */}
						<a href="/admin" className="site-footer__studio">
							Studio login
						</a>
						<a href={SITE_CREDIT.url} className="site-footer__credit" target="_blank" rel="noopener" data-cursor="Say hi">
							Made by <span>{SITE_CREDIT.name}</span> ↗
						</a>
					</p>
					<ul>
						{links.map((l) => (
							<li key={l.label}>
								<a href={l.href} {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
									{l.label}
								</a>
							</li>
						))}
					</ul>
				</div>
			</div>

			{/* Signature: SVG textLength makes the name span the full width at any size; the viewBox cuts the letters
			    off near the bottom edge, where the fade has nearly reached nothing, so it sits quietly under the footer. */}
			<div className="site-footer__signature" aria-hidden="true">
				<svg viewBox="-6 0 1012 96" preserveAspectRatio="xMidYMid meet">
					<defs>
						<linearGradient id="sig-fade" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor="#fff" stopOpacity="0.5" />
							<stop offset="1" stopColor="#fff" stopOpacity="0.04" />
						</linearGradient>
					</defs>
					<text
						x="0"
						y="118"
						textLength="1000"
						lengthAdjust="spacingAndGlyphs"
						fill="url(#sig-fade)"
						style={{ fontFamily: "var(--font-raleway), sans-serif", fontWeight: 300, fontSize: 158 }}
					>
						<SignatureName name={settings.siteName.toUpperCase()} />
					</text>
				</svg>
			</div>
		</footer>
	);
}
