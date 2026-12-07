"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ADMIN_FLAG_KEY } from "@/lib/theme";

/**
 * "Edit" shortcut for the site owner. Shown only on devices where /admin has
 * been opened (a localStorage flag), so cached pages stay identical for
 * everyone. Not a security boundary: Cloudflare Access guards /admin.
 * On a project page it opens that project's editor.
 */
export function AdminPill() {
	const pathname = usePathname();
	const [href, setHref] = useState<string | null>(null);

	useEffect(() => {
		let flagged = false;
		try {
			flagged = localStorage.getItem(ADMIN_FLAG_KEY) === "1";
		} catch {}
		const projectId = flagged ? document.querySelector<HTMLElement>("[data-project-id]")?.dataset.projectId : undefined;
		// Syncs with browser-only state after navigation; there is no server value to render instead.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setHref(!flagged ? null : projectId ? `/admin?project=${encodeURIComponent(projectId)}` : "/admin");
	}, [pathname]);

	if (!href) return null;
	return (
		<a className="admin-pill" href={href}>
			<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
				<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
			</svg>
			{href === "/admin" ? "Admin" : "Edit project"}
		</a>
	);
}
