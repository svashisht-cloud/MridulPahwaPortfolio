import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { adminCreateReviewLink } from "@/lib/data/reviews";
import { parseReviewLink } from "@/lib/reviews";

export const dynamic = "force-dynamic";

/** POST {projectId?, label?}: a new /review/<code> link. Its page renders on first visit. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseReviewLink(body);
	if (Object.keys(errors).length) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		return json({ link: await adminCreateReviewLink(ctx.db, data) }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}
