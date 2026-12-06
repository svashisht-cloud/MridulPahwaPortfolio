import { Suspense } from "react";
import { AdminApp } from "@/components/admin/AdminApp";

/**
 * A static shell (prerendered, no data). Cloudflare Access guards it, and
 * worker.ts plus every /api/admin/* handler check the Access token again.
 */
export default function AdminPage() {
	return (
		<Suspense fallback={<p className="admin-loading">Loading…</p>}>
			<AdminApp />
		</Suspense>
	);
}
