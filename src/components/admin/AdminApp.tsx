"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE_NAME } from "@/lib/site-config";
import { ADMIN_FLAG_KEY } from "@/lib/theme";
import { api } from "./api";
import { HeroEditor } from "./HeroEditor";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectList } from "./ProjectList";
import { ReviewsEditor } from "./ReviewsEditor";
import { SettingsEditor } from "./SettingsEditor";

/**
 * The whole admin, in the browser. /admin is a static shell with no data;
 * everything loads from /api/admin/*, which checks the Access login. Views:
 * /admin (projects), /admin?project=<id> (editor), /admin?view=hero (home
 * hero photos), /admin?view=reviews (reviews and review links) and
 * /admin?view=settings (site settings), switched with
 * history.pushState, which Next keeps in sync with useSearchParams.
 */
export function AdminApp() {
	const params = useSearchParams();
	const projectId = params.get("project");
	const requested = params.get("view");
	const view = projectId ? "project" : requested === "settings" || requested === "hero" || requested === "reviews" ? requested : "projects";
	const [email, setEmail] = useState<string | null>(null);
	const [pillOn, setPillOn] = useState(true);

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
						<button type="button" aria-current={view === "hero" ? "page" : undefined} onClick={() => navigate("/admin?view=hero")}>
							Home hero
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
