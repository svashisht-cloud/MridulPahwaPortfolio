import { getCloudflareContext } from "@opennextjs/cloudflare";
import { serveMedia } from "@/lib/media/serve";

export const dynamic = "force-dynamic";

/**
 * GET /media/<width>/<key>. In the Worker, worker.ts serves this path before
 * Next starts (this handler never runs there). This copy serves `next dev`.
 */
async function handle(request: Request) {
	const { env } = await getCloudflareContext({ async: true });
	return serveMedia(request, env.MEDIA_BUCKET, new URL(request.url).pathname);
}

export { handle as GET, handle as HEAD };
