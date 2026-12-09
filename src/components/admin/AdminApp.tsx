"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE_NAME } from "@/lib/site-config";
import { ADMIN_FLAG_KEY, setAdminTheme } from "@/lib/theme";
import { api } from "./api";
import { CategoriesEditor } from "./CategoriesEditor";
import { HeroEditor } from "./HeroEditor";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectList } from "./ProjectList";
import { ReviewsEditor } from "./ReviewsEditor";
import { ServicesEditor, SettingsEditor } from "./SettingsEditor";
import { uploadsInProgress } from "./Uploader";

/**
 * The whole admin, in the browser. /admin is a static shell with no data;
 * everything loads from /api/admin/*, which checks the Access login. Views:
 * /admin (projects), /admin?project=<id> (editor), /admin?view=hero (home
 * hero photos), /admin?view=portfolios (categories: names, covers, order),
 * /admin?view=services (the services list),
 * /admin?view=reviews (reviews and review links) and
 * /admin?view=settings (site settings), switched with
 * history.pushState, which Next keeps in sync with useSearchParams.
 */
export function AdminApp() {
	const params = useSearchParams();
	const projectId = params.get("project");
	const requested = params.get("view");
	const view = projectId
		? "project"
		: requested === "settings" || requested === "hero" || requested === "reviews" || requested === "portfolios" || requested === "services"
			? requested
			: "projects";
	const [email, setEmail] = useState<string | null>(null);
	const [pillOn, setPillOn] = useState(true);
	// The layout's script set html[data-admin-theme]; CSS shows the matching icon, so no state is needed.
	const toggleTheme = () => setAdminTheme(document.documentElement.dataset.adminTheme === "dark" ? "light" : "dark");

	useEffect(() => {
		api<{ email: string }>("/me")
			.then((r) => {
				setEmail(r.email);
				// Signed in: show the "Edit" shortcut on the public site on this device,
				// unless it was hidden here before.
				try {
					if (localStorage.getItem(ADMIN_FLAG_KEY) === "off") setPillOn(false);
					else localStorage.setItem(ADMIN_FLAG_KEY, "1");
				} catch {}
			})
			.catch(() => setEmail(null));
	}, []);

	const togglePill = () => {
		const next = !pillOn;
		setPillOn(next);
		try {
			localStorage.setItem(ADMIN_FLAG_KEY, next ? "1" : "off");
		} catch {}
	};

	const navigate = (url: string) => {
		// Switching tabs unmounts the uploader, and the files still waiting would be lost.
		if (uploadsInProgress() && !window.confirm("Photos are still uploading. Leave anyway? The ones not finished will be lost.")) return;
		window.history.pushState(null, "", url);
		window.scrollTo(0, 0);
	};
	const go = (id: string | null) => navigate(id ? `/admin?project=${encodeURIComponent(id)}` : "/admin");

	return (
		<div className="admin">
			<header className="admin-bar">
				<div className="admin-row">
					<button type="button" className="admin-bar-title" onClick={() => go(null)}>
						{SITE_NAME} · Admin
					</button>
					<nav className="admin-tabs" aria-label="Admin sections">
						<button type="button" aria-current={view === "projects" || view === "project" ? "page" : undefined} onClick={() => go(null)}>
							Projects
						</button>
						<button type="button" aria-current={view === "portfolios" ? "page" : undefined} onClick={() => navigate("/admin?view=portfolios")}>
							Portfolios
						</button>
						<button type="button" aria-current={view === "services" ? "page" : undefined} onClick={() => navigate("/admin?view=services")}>
							Services
						</button>
						<button type="button" aria-current={view === "hero" ? "page" : undefined} onClick={() => navigate("/admin?view=hero")}>
							Home page
						</button>
						<button type="button" aria-current={view === "reviews" ? "page" : undefined} onClick={() => navigate("/admin?view=reviews")}>
							Reviews
						</button>
						<button type="button" aria-current={view === "settings" ? "page" : undefined} onClick={() => navigate("/admin?view=settings")}>
							Site settings
						</button>
					</nav>
				</div>
				<nav className="admin-row">
					<button
						type="button"
						className="admin-theme-btn"
						onClick={toggleTheme}
						aria-label="Switch the admin between light and dark mode"
						title="Light or dark mode"
					>
						<svg className="admin-theme-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
							<circle cx="12" cy="12" r="4.2" />
							<path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
						</svg>
						<svg className="admin-theme-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
							<path d="M20 14.6A8.5 8.5 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6Z" />
						</svg>
					</button>
					<a className="admin-link" href="/" target="_blank" rel="noreferrer">
						View site ↗
					</a>
					{email && (
						<button
							type="button"
							className="admin-link"
							onClick={togglePill}
							title="A small Edit button on the public site, only on this device"
						>
							{pillOn ? "Hide Edit button on site" : "Show Edit button on site"}
						</button>
					)}
					{email && <span className="admin-hint">{email}</span>}
					<a className="admin-link" href="/cdn-cgi/access/logout">
						Sign out
					</a>
				</nav>
			</header>
			<main className="admin-main">
				{view === "project" && projectId ? (
					<ProjectEditor key={projectId} id={projectId} onBack={() => go(null)} />
				) : view === "settings" ? (
					<SettingsEditor />
				) : view === "services" ? (
					<ServicesEditor />
				) : view === "portfolios" ? (
					<CategoriesEditor />
				) : view === "hero" ? (
					<HeroEditor />
				) : view === "reviews" ? (
					<ReviewsEditor />
				) : (
					<ProjectList onOpen={go} />
				)}
			</main>
		</div>
	);
}
