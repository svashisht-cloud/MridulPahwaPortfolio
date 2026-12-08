/**
 * Light/dark theme. The choice lives in localStorage; without one the system
 * setting wins. THEME_SCRIPT runs inline in <head> before first paint, so a
 * cached static page never flashes the wrong theme.
 */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

export const THEME_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)},d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function a(){var t=localStorage.getItem(k);d.dataset.theme=t==="light"||t==="dark"?t:m.matches?"dark":"light"}a();m.addEventListener("change",a)}catch(e){}})()`;

export function currentTheme(): Theme {
	return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** Switch theme and remember it, crossfading where the browser supports view transitions. */
export function setTheme(theme: Theme) {
	const apply = () => {
		document.documentElement.dataset.theme = theme;
	};
	try {
		localStorage.setItem(THEME_STORAGE_KEY, theme);
	} catch {
		// Private mode: the switch still works for this page.
	}
	const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (!reduce && typeof document.startViewTransition === "function") document.startViewTransition(apply);
	else apply();
}

/** localStorage flag set when /admin loads on this device; shows the "Edit" pill on public pages. */
export const ADMIN_FLAG_KEY = "mp_admin";

/** The admin's own light/dark choice (independent of the site's theme), on this device. */
export const ADMIN_THEME_KEY = "mp_admin_theme";
export type AdminTheme = "light" | "dark";

/** Inline in the admin layout: sets html[data-admin-theme] before the admin draws (saved choice, else the system's). */
export const ADMIN_THEME_SCRIPT = `try{var t=localStorage.getItem("${ADMIN_THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.adminTheme=t}catch(e){}`;

export function setAdminTheme(theme: AdminTheme): void {
	document.documentElement.dataset.adminTheme = theme;
	try {
		localStorage.setItem(ADMIN_THEME_KEY, theme);
	} catch {}
}
