import { adminContext, errorResponse, fail, idParam, json, readJson } from "@/lib/admin/api";
import { adminDeleteReviewLink, adminSetReviewLinkActive } from "@/lib/data/reviews";
import { revalidateContent } from "@/lib/revalidate";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** PATCH {active}: switch a link on or off. Its page re-renders (a switched-off link shows "not found"). */
export async function PATCH(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const active = (body as { active?: unknown })?.active;
	if (typeof active !== "boolean") return fail("Expected {active: true|false}.", 400);
	try {
		const code = await adminSetReviewLinkActive(ctx.db, id, active);
		if (!code) return fail("Not found.", 404);
		return json({ ok: true, revalidated: revalidateContent([`/review/${code}`]) });
	} catch (err) {
		return errorResponse(err);
	}
}

/** DELETE: the link. Reviews sent through it stay. */
export async function DELETE(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	try {
		const code = await adminDeleteReviewLink(ctx.db, id);
		if (!code) return fail("Not found.", 404);
		return json({ ok: true, revalidated: revalidateContent([`/review/${code}`]) });
	} catch (err) {
		return errorResponse(err);
	}
}
