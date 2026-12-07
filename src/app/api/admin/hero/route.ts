import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseIdList } from "@/lib/admin/validate";
import { HERO_MAX, adminGetHero, adminSetHero } from "@/lib/data/admin";
import { revalidateContent } from "@/lib/revalidate";

export const dynamic = "force-dynamic";

/** GET: the home hero photo ids, left to right. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		return json({ ids: await adminGetHero(ctx.db), max: HERO_MAX });
	} catch (err) {
		return errorResponse(err);
	}
}

/** PUT {ids}: replace the hero photos (at most HERO_MAX). Only the home page shows them. */
export async function PUT(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body, HERO_MAX);
	if (!ids) return fail(`Choose up to ${HERO_MAX} different photos.`, 400);
	try {
		return json({ ids: await adminSetHero(ctx.db, ids), revalidated: revalidateContent(["/"]) });
	} catch (err) {
		return errorResponse(err);
	}
}
