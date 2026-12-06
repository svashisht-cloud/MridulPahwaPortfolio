import { getSearchIndex } from "@/lib/data";

/**
 * GET /search-index.json: the client-side search index (published projects
 * only). Prerendered and served from the page cache like a page; a publish
 * refreshes it with revalidateContent(["/search-index.json"]).
 */
export const dynamic = "force-static";

export async function GET() {
	return Response.json(await getSearchIndex());
}
