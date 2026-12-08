import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseIdList } from "@/lib/admin/validate";
import { adminReorderReviews } from "@/lib/data/reviews";
import { revalidateContent } from "@/lib/revalidate";

export const dynamic = "force-dynamic";

/** POST {ids}: the order of the reviews shown on the home page. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body);
	if (!ids) return fail("Invalid order.", 400);
	try {
		await adminReorderReviews(ctx.db, ids);
		return json({ ok: true, revalidated: revalidateContent(["/", "/reviews"]) });
	} catch (err) {
		return errorResponse(err);
	}
}
