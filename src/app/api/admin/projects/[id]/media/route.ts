import { adminContext, errorResponse, fail, idParam, json, publishChange, readJson } from "@/lib/admin/api";
import { parseNewImage, parseNewVideo } from "@/lib/admin/validate";
import { IMAGE_WIDTHS, variantKey } from "@/lib/images";
import { adminAddImage, adminAddVideo, adminProjectExists, adminPublishState } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * POST: adds an item to the project.
 * - A photo: saves its row after the browser uploaded its two web copies and the
 *   original. Saved last, so a failed upload never leaves a row pointing at nothing.
 * - A video, {kind: "youtube", url, title?}: checked with YouTube's oEmbed (it
 *   must exist, be public or unlisted, and allow embedding), which also gives
 *   its title when none is typed. If YouTube can't be reached, it's saved anyway.
 */
export async function POST(request: Request, { params }: Params) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const id = await idParam(params);
	if (!id) return fail("Not found.", 404);
	const body = await readJson(request);
	if (body instanceof Response) return body;
	try {
		if (!(await adminProjectExists(ctx.db, id))) return fail("Not found.", 404);
		let media;
		if (typeof body === "object" && body !== null && (body as { kind?: unknown }).kind === "youtube") {
			const { data, error } = parseNewVideo(body);
			if (!data) return fail(error ?? "Invalid video.", 400, { url: error ?? "Invalid video." });
			const check = await youtubeOEmbed(data.youtubeId);
			if (check.status === "missing") return fail("That video wasn't found.", 422, { url: "That video wasn't found." });
			if (check.status === "no-embed") {
				return fail("That video is private, or its owner doesn't allow embedding.", 422, { url: "That video is private, or its owner doesn't allow embedding." });
			}
			media = await adminAddVideo(ctx.db, id, { id: crypto.randomUUID(), youtubeId: data.youtubeId, title: data.title ?? check.title ?? null });
		} else {
			const { data, error } = parseNewImage(body, id);
			if (!data) return fail(error ?? "Invalid photo.", 400);
			// Finalize only after both web copies and the archived original exist.
			const stored = await Promise.all([
				...IMAGE_WIDTHS.map((w) => ctx.env.MEDIA_BUCKET?.head(variantKey(data.r2Key, w))),
				ctx.env.ORIGINALS_BUCKET?.head(data.r2Key),
			]);
			if (stored.some((o) => !o)) return fail("The upload didn't finish. Please try again.", 409);
			media = await adminAddImage(ctx.db, id, data);
		}
		const state = await adminPublishState(ctx.db, id);
		return json({ media, revalidated: publishChange(state, state) }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}

/** YouTube's oEmbed for one video: 401/403 = private or embedding off, 400/404 = missing. */
async function youtubeOEmbed(youtubeId: string): Promise<{ status: "ok" | "missing" | "no-embed" | "unknown"; title?: string }> {
	const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}`;
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
		if (res.status === 401 || res.status === 403) return { status: "no-embed" };
		if (res.status === 400 || res.status === 404) return { status: "missing" };
		if (!res.ok) return { status: "unknown" };
		const body = (await res.json()) as { title?: unknown };
		return { status: "ok", title: typeof body.title === "string" ? body.title.slice(0, 200) : undefined };
	} catch {
		return { status: "unknown" };
	}
}
