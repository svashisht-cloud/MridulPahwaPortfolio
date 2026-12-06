import { adminContext } from "@/lib/admin/api";
import { adminProjectExists } from "@/lib/data/admin";
import { handleUpload } from "@/lib/media/upload";

export const dynamic = "force-dynamic";

/**
 * PUT: one file into R2. In the Worker, worker.ts handles this path itself and
 * streams the body (this handler never runs there). This copy serves `next dev`,
 * where the body is buffered.
 */
export async function PUT(request: Request) {
	const ctx = await adminContext(request);
	if (ctx instanceof Response) return ctx;
	return handleUpload(request, {
		media: ctx.env.MEDIA_BUCKET,
		originals: ctx.env.ORIGINALS_BUCKET,
		projectExists: (id) => adminProjectExists(ctx.db, id),
		stream: false,
	});
}
