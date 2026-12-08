import { adminContext, errorResponse, fail, json, publishEverything, readJson } from "@/lib/admin/api";
import { parseIdList } from "@/lib/admin/validate";
import { adminReorderCategories } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** POST {ids}: the new portfolio order (the menu and /portfolios), so everything re-renders. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body);
	if (!ids) return fail("Invalid order.", 400);
	try {
		await adminReorderCategories(ctx.db, ids);
		return json({ ok: true, revalidated: publishEverything() });
	} catch (err) {
		return errorResponse(err);
	}
}
