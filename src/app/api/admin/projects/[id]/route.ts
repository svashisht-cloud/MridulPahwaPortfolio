import { adminContext, flushPhotoCleanup, errorResponse, fail, idParam, json, publishChange, readJson } from "@/lib/admin/api";
import { parseProjectPatch } from "@/lib/admin/validate";
import {
	adminDeleteProject,
	adminGetProject,
	adminListCategories,
	adminPublishState,
	adminUpdateProject,
} from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET: the project (any status) with all media, plus the categories for the picker. */
export async function GET(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	try {
		const [project, categories] = await Promise.all([adminGetProject(ctx.db, id), adminListCategories(ctx.db)]);
		if (!project) return fail("Not found.", 404);
		return json({ project, categories });
	} catch (err) {
		return errorResponse(err);
	}
}

/** PATCH: any project fields. Re-renders the pages it showed on before and shows on after. */
export async function PATCH(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseProjectPatch(body);
	if (Object.keys(errors).length) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const before = await adminPublishState(ctx.db, id);
		if (!before) return fail("Not found.", 404);
		await adminUpdateProject(ctx.db, id, data);
		const after = await adminPublishState(ctx.db, id);
		const revalidated = publishChange(before, after);
		const project = await adminGetProject(ctx.db, id);
		return json({ project, revalidated });
	} catch (err) {
		return errorResponse(err);
	}
}

/** DELETE: the project, its media rows and its photos in R2. */
export async function DELETE(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	try {
		const before = await adminPublishState(ctx.db, id);
		const keys = await adminDeleteProject(ctx.db, id);
		if (!keys) return fail("Not found.", 404);
		const revalidated = publishChange(before, null);
		if (keys.length) await flushPhotoCleanup(ctx);
		return json({ ok: true, revalidated });
	} catch (err) {
		return errorResponse(err);
	}
}
