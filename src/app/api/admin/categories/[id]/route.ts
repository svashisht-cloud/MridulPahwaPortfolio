import { adminContext, errorResponse, fail, json, publishEverything, readJson } from "@/lib/admin/api";
import { parseCategoryPatch } from "@/lib/admin/validate";
import { adminDeleteCategory, adminUpdateCategory } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * PATCH {name?, slug?, description?, coverMediaId?}. Categories are in the menu
 * on every page, so any change re-renders everything (the old address too).
 */
export async function PATCH(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseCategoryPatch(body);
	if (Object.keys(errors).length > 0) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const result = await adminUpdateCategory(ctx.db, (await params).id, data);
		if (!result) return fail("Not found.", 404);
		return json({ ok: true, slug: result.after, revalidated: publishEverything() });
	} catch (err) {
		return errorResponse(err);
	}
}

/** DELETE: the category goes; its projects stay, without a category. */
export async function DELETE(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		const slug = await adminDeleteCategory(ctx.db, (await params).id);
		if (!slug) return fail("Not found.", 404);
		return json({ ok: true, revalidated: publishEverything() });
	} catch (err) {
		return errorResponse(err);
	}
}
