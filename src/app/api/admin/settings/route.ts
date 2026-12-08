import { adminContext, flushPhotoCleanup, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseSettingsPatch } from "@/lib/admin/validate";
import { adminGetSettings, adminListCategories, adminSetSettings } from "@/lib/data/admin";
import { revalidateContent } from "@/lib/revalidate";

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
		await adminSetSettings(ctx.db, data);
		const { settings, photos } = await adminGetSettings(ctx.db);
		if (data.trusted !== undefined || data.aboutPhoto !== undefined) await flushPhotoCleanup(ctx);
		return json({ settings, photos, revalidated: revalidateContent(["/"], { layout: true }) });
	} catch (err) {
		return errorResponse(err);
	}
}
