/**
 * GET /media/<1200|2560>/<key>: a stored web copy from the media bucket. Runs in
 * worker.ts before OpenNext (no Next boot), and from a route handler under
 * `next dev`. Only until launch: then media.<domain> serves the bucket directly.
 * Keys are never reused, so responses are immutable.
 */
import { variantKey } from "../images";
import { parseMediaPath } from "./keys";

export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** The subset of R2Bucket used here (lets tests use a fake). */
export interface MediaReader {
	get(key: string, options?: { onlyIf?: Headers }): Promise<MediaObject | MediaObjectHead | null>;
}
export interface MediaObjectHead {
	httpEtag: string;
	size: number;
	httpMetadata?: { contentType?: string };
}
export interface MediaObject extends MediaObjectHead {
	body: ReadableStream;
}

const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } });

export async function serveMedia(request: Request, bucket: MediaReader | undefined, pathname: string): Promise<Response> {
	if (request.method !== "GET" && request.method !== "HEAD") {
		return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
	}
	const target = parseMediaPath(pathname);
	if (!target || !bucket) return notFound();

	const object = await bucket.get(variantKey(target.key, target.width), { onlyIf: request.headers });
	if (!object) return notFound();

	const headers = new Headers({
		"cache-control": MEDIA_CACHE_CONTROL,
		"content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
		etag: object.httpEtag,
		"x-content-type-options": "nosniff",
	});
	// A conditional request that matched: R2 returns the object without a body.
	if (!("body" in object) || !object.body) return new Response(null, { status: 304, headers });
	if (request.method === "HEAD") {
		headers.set("content-length", String(object.size));
		return new Response(null, { status: 200, headers });
	}
	return new Response(object.body, { status: 200, headers });
}
