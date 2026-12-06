import { adminContext, json } from "@/lib/admin/api";

export const dynamic = "force-dynamic";

/** GET: who is signed in (the admin header shows it). */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	return json({ email: ctx.email });
}
