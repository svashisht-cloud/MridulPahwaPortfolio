"use client";

import Link from "next/link";
import { RollText } from "@/components/fx/RollText";
import { useEffect, useRef } from "react";
import { NAV } from "@/lib/site-config";
import type { MenuCategory, Settings } from "@/lib/types";
import { SocialLinks } from "./SocialIcon";
import { ThemeToggle } from "./ThemeToggle";

export const isActive = (pathname: string, href: string) =>
	href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

interface Props {
	open: boolean;
	pathname: string;
	settings: Settings;
	menuCategories: MenuCategory[];
	onClose: () => void;
	onSearch: () => void;
}

/**
 * The site menu: a dark panel that slides in from the left over a dimmed page.
 * Always in the DOM (so it can animate); `inert` while closed.
 */
export function SiteMenu({ open, pathname, settings, menuCategories, onClose, onSearch }: Props) {
	const panelRef = useRef<HTMLElement>(null);

	useEffect(() => {
		if (open) panelRef.current?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
	}, [open]);

	const current = (href: string) => (isActive(pathname, href) ? "page" : undefined);

	return (
		<div id="site-menu" className="site-menu" data-open={open || undefined} inert={!open}>
			<div className="site-menu__backdrop" onClick={onClose} aria-hidden="true" />
			<nav ref={panelRef} className="site-menu__panel" aria-label="Main" data-lenis-prevent>
				<ul className="site-menu__links">
					{NAV.map((l, i) => (
						<li key={l.href} style={{ "--i": i } as React.CSSProperties}>
							<Link href={l.href} aria-current={l.href === "/portfolios" ? (pathname === l.href ? "page" : undefined) : current(l.href)}>
								<RollText>{l.label}</RollText>
							</Link>
							{l.href === "/portfolios" && menuCategories.length > 0 && (
								<ul className="site-menu__sub">
									{menuCategories.map((c) => {
										const href = `/portfolios/${c.slug}`;
										return (
											<li key={c.slug}>
												<Link href={href} aria-current={pathname === href ? "page" : undefined}>
													{c.name}
												</Link>
											</li>
										);
									})}
								</ul>
							)}
						</li>
					))}
				</ul>

				<div className="site-menu__foot">
					<div className="site-menu__actions">
						<button type="button" onClick={onSearch}>
							Search
						</button>
						<ThemeToggle withLabel />
						{settings.calendlyUrl && (
							<a href={settings.calendlyUrl} target="_blank" rel="noopener noreferrer">
								Book a call ↗
							</a>
						)}
					</div>
					<SocialLinks socials={settings.socials} className="site-menu__socials" size={20} />
				</div>
			</nav>
		</div>
	);
}
