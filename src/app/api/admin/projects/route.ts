import { adminContext, errorResponse, fail, json, readJson } from "@/lib/admin/api";
import { parseProjectPatch } from "@/lib/admin/validate";
import { adminCreateProject, adminListCategories, adminListProjects } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

/** GET: every project (drafts included) and the categories. */
export async function GET(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	try {
		const [projects, categories] = await Promise.all([adminListProjects(ctx.db), adminListCategories(ctx.db)]);
		return json({ projects, categories });
	} catch (err) {
		return errorResponse(err);
	}
}

/** POST {title}: a new draft at the top of the list. Drafts aren't public, so nothing is re-rendered. */
export async function POST(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	const body = await readJson(request);
	if (body instanceof Response) return body;
	const { data, errors } = parseProjectPatch({ title: (body as { title?: unknown })?.title ?? "" });
	if (!data.title) return fail("Please fix the highlighted fields.", 422, errors);
	try {
		const id = crypto.randomUUID();
		const slug = await adminCreateProject(ctx.db, { id, title: data.title });
		return json({ id, slug }, 201);
	} catch (err) {
		return errorResponse(err);
	}
}
