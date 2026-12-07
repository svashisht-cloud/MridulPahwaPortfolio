"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE_NAME } from "@/lib/site-config";
import { ADMIN_FLAG_KEY } from "@/lib/theme";
import { api } from "./api";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectList } from "./ProjectList";

/**
 * The whole admin, in the browser. /admin is a static shell with no data;
 * everything loads from /api/admin/*, which checks the Access login. Views:
 * /admin (projects) and /admin?project=<id> (editor), switched with
 * history.pushState, which Next keeps in sync with useSearchParams.
 */
export function AdminApp() {
	const params = useSearchParams();
	const projectId = params.get("project");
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

	const go = (id: string | null) => {
		window.history.pushState(null, "", id ? `/admin?project=${encodeURIComponent(id)}` : "/admin");
		window.scrollTo(0, 0);
	};

	return (
		<div className="admin">
			<header className="admin-bar">
				<button type="button" className="admin-bar-title" onClick={() => go(null)}>
					{SITE_NAME} · Admin
				</button>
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
				{projectId ? <ProjectEditor key={projectId} id={projectId} onBack={() => go(null)} /> : <ProjectList onOpen={go} />}
			</main>
		</div>
	);
}
