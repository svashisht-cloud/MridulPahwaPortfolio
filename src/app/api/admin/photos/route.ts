import { adminContext, errorResponse, json } from "@/lib/admin/api";
import { adminListPhotos } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** GET ?offset=N: photos for the admin's photo picker, newest first, 60 at a time. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const offset = Math.max(0, Math.min(100_000, Number(new URL(request.url).searchParams.get("offset")) || 0));
	try {
		return json(await adminListPhotos(ctx.db, { offset }));
	} catch (err) {
		return errorResponse(err);
	}
}
