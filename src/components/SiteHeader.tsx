"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { HEADER_CONDENSE_AT } from "@/lib/scroll-config";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site-config";
import type { MenuCategory, Settings } from "@/lib/types";
import { SearchOverlay } from "./SearchOverlay";
import { SiteMenu } from "./SiteMenu";
import { useSmoothScroll } from "./SmoothScroll";
import { SocialLinks } from "./SocialIcon";
import { ThemeToggle } from "./ThemeToggle";
import { useScrolledPast } from "./useScrolledPast";

/**
 * Header: socials (left), name and tagline (centre), theme switch and menu
 * button (right). Transparent over the home hero, solid elsewhere; condenses
 * on scroll. The menu button opens SiteMenu.
 */
export function SiteHeader({ settings, menuCategories }: { settings: Settings; menuCategories: MenuCategory[] }) {
	const pathname = usePathname();
	const condensed = useScrolledPast(HEADER_CONDENSE_AT);
	const { stop, start } = useSmoothScroll();
	const [menuOpen, setMenuOpen] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
	const menuBtn = useRef<HTMLButtonElement>(null);
	// Home: transparent header floating over full-screen photos.
	const overlay = pathname === "/";

	// Close panels on navigation (adjusting state during render, per React docs).
	const [lastPath, setLastPath] = useState(pathname);
	if (pathname !== lastPath) {
		setLastPath(pathname);
		setMenuOpen(false);
		setSearchOpen(false);
	}

	useEffect(() => {
		if (!menuOpen) return;
		const button = menuBtn.current;
		stop();
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
		window.addEventListener("keydown", onKey);
		return () => {
			start();
			window.removeEventListener("keydown", onKey);
			// Give focus back to the button if it was inside the menu.
			if (document.activeElement?.closest("#site-menu") || document.activeElement === document.body) {
				button?.focus({ preventScroll: true });
			}
		};
	}, [menuOpen, stop, start]);

	const closeMenu = useCallback(() => setMenuOpen(false), []);
	const closeSearch = useCallback(() => setSearchOpen(false), []);
	const openSearch = useCallback(() => {
		setMenuOpen(false);
		setSearchOpen(true);
	}, []);

	return (
		<>
			<header
				className="site-header"
				data-variant={overlay ? "overlay" : "solid"}
				data-condensed={condensed || undefined}
				data-menu-open={menuOpen || undefined}
			>
				<div className="site-header__inner">
					<SocialLinks socials={settings.socials} className="site-header__socials" />

					<Link href="/" className="site-header__brand">
						<span className="site-header__logo">{SITE_NAME}</span>
						<span className="site-header__tagline">{SITE_TAGLINE}</span>
					</Link>

					<div className="site-header__actions">
						<ThemeToggle />
						<button
							ref={menuBtn}
							type="button"
							className="site-header__menu-btn"
							data-magnetic
							aria-expanded={menuOpen}
							aria-controls="site-menu"
							onClick={() => setMenuOpen((o) => !o)}
						>
							<span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
							<span aria-hidden="true" className="site-header__burger" />
						</button>
					</div>
				</div>
			</header>

			<SiteMenu
				open={menuOpen}
				pathname={pathname}
				settings={settings}
				menuCategories={menuCategories}
				onClose={closeMenu}
				onSearch={openSearch}
			/>
			<SearchOverlay open={searchOpen} onClose={closeSearch} />
		</>
	);
}
