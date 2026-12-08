import { adminContext, deletePhotoObjects, errorResponse, fail, json, readJson } from "@/lib/admin/api";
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
 * PUT {whatsapp?, calendlyUrl?, contactEmail?, socials?, services?, about?, cursor?, trusted?, googleReviewUrl?}: save the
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
		const logos = (t: { items: { logo: { r2Key: string } | null }[] }) => t.items.flatMap((i) => (i.logo ? [i.logo.r2Key] : []));
		const before = data.trusted ? logos((await adminGetSettings(ctx.db)).settings.trusted) : [];
		await adminSetSettings(ctx.db, data);
		const { settings, photos } = await adminGetSettings(ctx.db);
		// A logo taken out of "Trusted by" is deleted from R2 (logos have no other owner).
		const kept = new Set(logos(settings.trusted));
		await deletePhotoObjects(ctx.env, before.filter((k) => !kept.has(k)));
		return json({ settings, photos, revalidated: revalidateContent(["/"], { layout: true }) });
	} catch (err) {
		return errorResponse(err);
	}
}
