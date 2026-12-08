import { adminContext, errorResponse, json } from "@/lib/admin/api";
import { ID_RE } from "@/lib/admin/validate";
import { adminListPhotos } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** GET ?offset=N[&category=<id>]: photos for the admin's photo picker, newest first, 60 at a time. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const q = new URL(request.url).searchParams;
	const offset = Math.max(0, Math.min(100_000, Number(q.get("offset")) || 0));
	const category = q.get("category");
	try {
		return json(await adminListPhotos(ctx.db, { offset, categoryId: category && ID_RE.test(category) ? category : null }));
	} catch (err) {
		return errorResponse(err);
	}
}
