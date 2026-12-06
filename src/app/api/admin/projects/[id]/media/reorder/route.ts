import { adminContext, errorResponse, fail, idParam, json, publishChange, readJson } from "@/lib/admin/api";
import { parseIdList } from "@/lib/admin/validate";
import { adminPublishState, adminReorderMedia } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** POST {ids}: the project's new media order. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body);
	if (!ids) return fail("Invalid order.", 400);
	try {
		const state = await adminPublishState(ctx.db, id);
		if (!state) return fail("Not found.", 404);
		await adminReorderMedia(ctx.db, id, ids);
		return json({ ok: true, revalidated: publishChange(state, state) });
	} catch (err) {
		return errorResponse(err);
	}
}
