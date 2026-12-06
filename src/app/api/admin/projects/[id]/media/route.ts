import { adminContext, errorResponse, fail, idParam, json, publishChange, readJson } from "@/lib/admin/api";
import { parseNewImage } from "@/lib/admin/validate";
import { adminAddImage, adminProjectExists, adminPublishState } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * POST: saves a photo row after the browser uploaded its two web copies and the
 * original. Saved last, so a failed upload never leaves a row pointing at nothing.
 */
export async function POST(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, error } = parseNewImage(body, id);
	if (!data) return fail(error ?? "Invalid photo.", 400);
	try {
		if (!(await adminProjectExists(ctx.db, id))) return fail("Not found.", 404);
		// The web copies must really be there.
		const stored = await ctx.env.MEDIA_BUCKET?.head(`1200/${data.r2Key}`);
		if (!stored) return fail("The upload didn't finish. Please try again.", 409);
		const media = await adminAddImage(ctx.db, id, data);
		const state = await adminPublishState(ctx.db, id);
		return json({ media, revalidated: publishChange(state, state) }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}
