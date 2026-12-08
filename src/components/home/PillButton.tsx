import Link from "next/link";

/** The outlined, mono-caps button the home sections use. The fill sweeps in on hover (CSS). */
export function PillButton({ href, children, tone = "ink" }: { href: string; children: React.ReactNode; tone?: "ink" | "accent" }) {
	return (
		<Link href={href} className="pill-btn" data-tone={tone} data-magnetic>
			<span className="pill-btn__label">{children}</span>
			<span className="pill-btn__arrow" aria-hidden="true">
				→
			</span>
		</Link>
	);
}
