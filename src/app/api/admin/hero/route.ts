import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseIdList } from "@/lib/admin/validate";
import { HERO_MAX, adminGetHeroPhotos, adminGetSettings, adminSetHero, adminSetSettings } from "@/lib/data/admin";
import type { Db } from "@/lib/data/queries";
import { revalidateContent } from "@/lib/revalidate";
import { isHeroTextSize } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The hero as the editor sees it: photo ids, the photos with their project, and the headline size. */
async function heroState(db: Db) {
	const [photos, { settings }] = await Promise.all([adminGetHeroPhotos(db), adminGetSettings(db)]);
	return { ids: photos.map((p) => p.media.id), photos, textSize: settings.heroText, max: HERO_MAX };
}

/** GET: the home hero photos (left to right) and the headline size. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		return json(await heroState(ctx.db));
	} catch (err) {
		return errorResponse(err);
	}
}

/** PUT {ids, textSize?}: replace the hero photos (at most HERO_MAX) and the headline size. Only the home page shows them. */
export async function PUT(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body, HERO_MAX);
	if (!ids) return fail(`Choose up to ${HERO_MAX} different photos.`, 400);
	const textSize = (body as { textSize?: unknown }).textSize;
	if (textSize !== undefined && !isHeroTextSize(textSize)) return fail("Pick small, medium or large for the headline.", 400);
	try {
		await adminSetHero(ctx.db, ids);
		if (textSize !== undefined) await adminSetSettings(ctx.db, { heroText: textSize });
		return json({ ...(await heroState(ctx.db)), revalidated: revalidateContent(["/"]) });
	} catch (err) {
		return errorResponse(err);
	}
}
