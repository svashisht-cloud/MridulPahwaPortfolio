"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE_NAME } from "@/lib/site-config";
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

	useEffect(() => {
		api<{ email: string }>("/me")
			.then((r) => setEmail(r.email))
			.catch(() => setEmail(null));
	}, []);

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
