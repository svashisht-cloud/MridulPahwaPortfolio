import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseIdList, parseSettingsPatch } from "@/lib/admin/validate";
import { HERO_MAX, adminGetHeroPhotos, adminGetSettings, adminSetHero, adminSetSettings } from "@/lib/data/admin";
import type { Db } from "@/lib/data/queries";
import { revalidateContent } from "@/lib/revalidate";
import { isHeroTextSize } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The hero as the editor sees it: photo ids, the photos with their project, the headline and its size. */
async function heroState(db: Db) {
	const [photos, { settings }] = await Promise.all([adminGetHeroPhotos(db), adminGetSettings(db)]);
	return { ids: photos.map((p) => p.media.id), photos, textSize: settings.heroText, headline: settings.heroHeadline, max: HERO_MAX };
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

/** PUT {ids, textSize?, headline?}: replace the hero photos (at most HERO_MAX), the headline size and its lines. Only the home page shows them. */
export async function PUT(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const ids = parseIdList(body, HERO_MAX);
	if (!ids) return fail(`Choose up to ${HERO_MAX} different photos.`, 400);
	const textSize = (body as { textSize?: unknown }).textSize;
	if (textSize !== undefined && !isHeroTextSize(textSize)) return fail("Pick small, medium or large for the headline.", 400);
	const headline = (body as { headline?: unknown }).headline;
	const parsed = headline === undefined ? null : parseSettingsPatch({ heroHeadline: headline });
	if (parsed?.errors.heroHeadline) return fail(parsed.errors.heroHeadline, 400);
	try {
		await adminSetHero(ctx.db, ids);
		if (textSize !== undefined || parsed) await adminSetSettings(ctx.db, { ...(textSize !== undefined && { heroText: textSize }), ...parsed?.data });
		return json({ ...(await heroState(ctx.db)), revalidated: revalidateContent(["/"]) });
	} catch (err) {
		return errorResponse(err);
	}
}
