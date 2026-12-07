"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HEADER_CONDENSE_AT } from "@/lib/scroll-config";
import { NAV_LEFT, NAV_RIGHT, SITE_NAME } from "@/lib/site-config";
import { SearchOverlay } from "./SearchOverlay";
import { ThemeToggle } from "./ThemeToggle";
import { useSmoothScroll } from "./SmoothScroll";
import { useScrolledPast } from "./useScrolledPast";

const isActive = (pathname: string, href: string) =>
	href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

export function SiteHeader() {
	const pathname = usePathname();
	const condensed = useScrolledPast(HEADER_CONDENSE_AT);
	const { stop, start } = useSmoothScroll();
	const [menuOpen, setMenuOpen] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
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
		stop();
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
		window.addEventListener("keydown", onKey);
		return () => {
			start();
			window.removeEventListener("keydown", onKey);
		};
	}, [menuOpen, stop, start]);

	const link = (l: { href: string; label: string }) => (
		<li key={l.href}>
			<Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}>
				{l.label}
			</Link>
		</li>
	);

	const closeSearch = useCallback(() => setSearchOpen(false), []);

	const openSearch = () => {
		setMenuOpen(false);
		setSearchOpen(true);
	};

	return (
		<>
			<header
				className="site-header"
				data-variant={overlay ? "overlay" : "solid"}
				data-condensed={condensed || undefined}
				data-menu-open={menuOpen || undefined}
			>
				<div className="site-header__inner">
					<nav aria-label="Main" className="site-header__nav site-header__nav--left">
						<ul>{NAV_LEFT.map(link)}</ul>
					</nav>

					<Link href="/" className="site-header__logo">
						{SITE_NAME}
					</Link>

					<nav aria-label="Secondary" className="site-header__nav site-header__nav--right">
						<ul>
							{NAV_RIGHT.map(link)}
							<li>
								<button type="button" onClick={openSearch}>
									Search
								</button>
							</li>
							<li>
								<ThemeToggle />
							</li>
						</ul>
					</nav>

					<button
						type="button"
						className="site-header__menu-btn"
						aria-expanded={menuOpen}
						aria-controls="mobile-menu"
						onClick={() => setMenuOpen((o) => !o)}
					>
						<span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
						<span aria-hidden="true" className="site-header__burger" />
					</button>
				</div>
			</header>

			<div id="mobile-menu" className="mobile-menu" data-open={menuOpen || undefined} hidden={!menuOpen}>
				<ul>
					{[...NAV_LEFT, ...NAV_RIGHT].map(link)}
					<li>
						<button type="button" onClick={openSearch}>
							Search
						</button>
					</li>
					<li>
						<ThemeToggle withLabel />
					</li>
				</ul>
			</div>

			<SearchOverlay open={searchOpen} onClose={closeSearch} />
		</>
	);
}
