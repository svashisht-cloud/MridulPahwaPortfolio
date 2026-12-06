import { adminContext, deletePhotoObjects, errorResponse, fail, idParam, json, publishChange, readJson } from "@/lib/admin/api";
import { parseMediaPatch } from "@/lib/admin/validate";
import { adminDeleteMedia, adminPublishState, adminUpdateMedia } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** PATCH {alt?, layout?} */
export async function PATCH(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseMediaPatch(body);
	if (Object.keys(errors).length) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const media = await adminUpdateMedia(ctx.db, id, data);
		if (!media) return fail("Not found.", 404);
		const state = await adminPublishState(ctx.db, media.projectId);
		return json({ media, revalidated: publishChange(state, state) });
	} catch (err) {
		return errorResponse(err);
	}
}

/** DELETE: the row, then its files in R2. */
export async function DELETE(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	try {
		const deleted = await adminDeleteMedia(ctx.db, id);
		if (!deleted) return fail("Not found.", 404);
		const state = await adminPublishState(ctx.db, deleted.projectId);
		const revalidated = publishChange(state, state);
		if (deleted.r2Key) await deletePhotoObjects(ctx.env, [deleted.r2Key]);
		return json({ ok: true, revalidated });
	} catch (err) {
		return errorResponse(err);
	}
}
