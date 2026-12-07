"use client";

import { currentTheme, setTheme } from "@/lib/theme";

/**
 * Sun/moon switch. Which icon and label show is pure CSS on html[data-theme],
 * so the server HTML is identical for everyone and nothing mismatches on hydrate.
 */
export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
	return (
		<button
			type="button"
			className="theme-toggle"
			onClick={() => setTheme(currentTheme() === "dark" ? "light" : "dark")}
			aria-label={withLabel ? undefined : "Switch between light and dark mode"}
		>
			<svg className="theme-toggle__icon theme-toggle__icon--moon" viewBox="0 0 24 24" aria-hidden="true">
				<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
			</svg>
			<svg className="theme-toggle__icon theme-toggle__icon--sun" viewBox="0 0 24 24" aria-hidden="true">
				<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
				<path
					d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"
					stroke="currentColor"
					strokeWidth="1.5"
					strokeLinecap="round"
				/>
			</svg>
			{withLabel && (
				<>
					<span className="theme-toggle__label theme-toggle__label--dark">Dark mode</span>
					<span className="theme-toggle__label theme-toggle__label--light">Light mode</span>
				</>
			)}
		</button>
	);
}
