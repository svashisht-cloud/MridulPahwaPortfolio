import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { adminListProjects } from "@/lib/data/admin";
import { adminCreateReview, adminGetReview, adminListReviewLinks, adminListReviews, reviewProjectSlug } from "@/lib/data/reviews";
import { pathsForReview, revalidateContent } from "@/lib/revalidate";
import { parseReviewPatch } from "@/lib/reviews";

export const dynamic = "force-dynamic";

/** GET: every review (any status), the review links, and the projects for the pickers. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		const [reviews, links, projects] = await Promise.all([adminListReviews(ctx.db), adminListReviewLinks(ctx.db), adminListProjects(ctx.db)]);
		return json({ reviews, links, projects: projects.map((p) => ({ id: p.id, title: p.title, status: p.status })) });
	} catch (err) {
		return errorResponse(err);
	}
}

/** POST: a review typed in by the admin (from WhatsApp, Google…). Approved straight away. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseReviewPatch(body, { create: true });
	if (Object.keys(errors).length) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const id = await adminCreateReview(ctx.db, data);
		const review = await adminGetReview(ctx.db, id);
		const revalidated = review?.status === "approved" ? revalidateContent(pathsForReview([await reviewProjectSlug(ctx.db, review.projectId)])) : [];
		return json({ review, revalidated }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}
