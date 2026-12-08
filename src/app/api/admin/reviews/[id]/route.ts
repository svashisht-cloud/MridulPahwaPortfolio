import { adminContext, errorResponse, fail, idParam, json, readJson } from "@/lib/admin/api";
import { adminDeleteReview, adminGetReview, adminUpdateReview, reviewProjectSlug } from "@/lib/data/reviews";
import { pathsForReview, revalidateContent } from "@/lib/revalidate";
import { parseReviewPatch } from "@/lib/reviews";
import type { AdminReview } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Re-renders the pages a review showed on before or shows on after (drafted or new reviews touch nothing). */
async function republish(db: Parameters<typeof reviewProjectSlug>[0], before: AdminReview | null, after: AdminReview | null): Promise<string[]> {
	const shown = [before, after].filter((r): r is AdminReview => r?.status === "approved");
	if (shown.length === 0) return [];
	const slugs = await Promise.all(shown.map((r) => reviewProjectSlug(db, r.projectId)));
	return revalidateContent(pathsForReview(slugs));
}

/** PATCH: approve, hide, edit, attach to a project, show on home. */
export async function PATCH(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseReviewPatch(body);
	if (Object.keys(errors).length) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const before = await adminGetReview(ctx.db, id);
		if (!before) return fail("Not found.", 404);
		// A review shows only with the customer's permission (ticked on the form, or recorded here).
		if ((data.status ?? before.status) === "approved" && !(data.consent ?? before.consent)) {
			return fail("Record the customer's permission before approving.", 422, { consent: "The customer hasn't given permission yet." });
		}
		await adminUpdateReview(ctx.db, id, data);
		const review = await adminGetReview(ctx.db, id);
		return json({ review, revalidated: await republish(ctx.db, before, review) });
	} catch (err) {
		return errorResponse(err);
	}
}

/** DELETE: the review, for good. */
export async function DELETE(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	try {
		const before = await adminGetReview(ctx.db, id);
		if (!before || !(await adminDeleteReview(ctx.db, id))) return fail("Not found.", 404);
		return json({ ok: true, revalidated: await republish(ctx.db, before, null) });
	} catch (err) {
		return errorResponse(err);
	}
}
