import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseCategoryName } from "@/lib/admin/validate";
import { adminCategoryOverview, adminCreateCategory } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** GET: every category with its counts and cover, for the Portfolios tab. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		return json({ categories: await adminCategoryOverview(ctx.db) });
	} catch (err) {
		return errorResponse(err);
	}
}

/** POST {name}: a new category. It appears publicly only once a published project uses it. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { name, error } = parseCategoryName(body);
	if (!name) return fail(error ?? "Invalid name.", 422, { name: error ?? "Invalid name." });
	try {
		return json({ category: await adminCreateCategory(ctx.db, { id: crypto.randomUUID(), name }) }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}
