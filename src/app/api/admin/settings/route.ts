import { adminContext, deletePhotoObjects, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { SITE_ASSET_KEY_RE, parseSettingsPatch } from "@/lib/admin/validate";
import { adminGetSettings, adminListCategories, adminSetSettings } from "@/lib/data/admin";
import { revalidateContent } from "@/lib/revalidate";
import type { Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET: every editable setting, the photos chosen for services, and the categories (for the services' category picker). */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		const [{ settings, photos }, categories] = await Promise.all([adminGetSettings(ctx.db), adminListCategories(ctx.db)]);
		return json({ settings, photos, categories });
	} catch (err) {
		return errorResponse(err);
	}
}

/**
 * PUT {whatsapp?, calendlyUrl?, contactEmail?, socials?, services?, about?, cursor?, trusted?, googleReviewUrl?, aboutPhoto?}: save the
 * fields given. They show in the header, footer, menu, marquee, contact, about
 * and services, so every page re-renders on its next visit.
 */
export async function PUT(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseSettingsPatch(body);
	if (Object.keys(errors).length > 0) return fail("Please fix the highlighted fields.", 400, errors);
	try {
		// Site uploads (logos, an uploaded About photo) belong to no project: one taken out is deleted from R2.
		// Project photos picked for the About photo are never deleted here.
		const siteKeys = (s: Settings) => [
			...s.trusted.items.flatMap((i) => (i.logo ? [i.logo.r2Key] : [])),
			...(s.aboutPhoto && SITE_ASSET_KEY_RE.test(s.aboutPhoto.r2Key) ? [s.aboutPhoto.r2Key] : []),
		];
		const touchesAssets = data.trusted !== undefined || data.aboutPhoto !== undefined;
		const before = touchesAssets ? siteKeys((await adminGetSettings(ctx.db)).settings) : [];
		await adminSetSettings(ctx.db, data);
		const { settings, photos } = await adminGetSettings(ctx.db);
		const kept = new Set(siteKeys(settings));
		await deletePhotoObjects(ctx.env, before.filter((k) => !kept.has(k)));
		return json({ settings, photos, revalidated: revalidateContent(["/"], { layout: true }) });
	} catch (err) {
		return errorResponse(err);
	}
}
