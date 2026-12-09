/**
 * GET /media/<1200|2560>/<key>: a stored web copy from the media bucket, or
 * /media/video/<key>: the home video (with byte ranges, which Safari needs to play it). Runs in
 * worker.ts before OpenNext (no Next boot), and from a route handler under
 * `next dev`. Only until launch: then media.<domain> serves the bucket directly.
 * Keys are never reused, so responses are immutable.
 */
import { variantKey } from "../images";
import { parseMediaPath, videoObjectKey } from "./keys";

export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** The subset of R2Bucket used here (lets tests use a fake). */
export interface MediaReader {
	get(key: string, options?: { onlyIf?: Headers; range?: Headers }): Promise<MediaObject | MediaObjectHead | null>;
}
export interface MediaObjectHead {
	httpEtag: string;
	size: number;
	httpMetadata?: { contentType?: string };
	/** The part R2 returned for a Range request. */
	range?: { offset?: number; length?: number; suffix?: number };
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

	const video = target.width === "video";
	const objectKey = target.width === "video" ? videoObjectKey(target.key) : variantKey(target.key, target.width);
	const object = await bucket.get(objectKey, video ? { onlyIf: request.headers, range: request.headers } : { onlyIf: request.headers });
	if (!object) return notFound();

	const headers = new Headers({
		"cache-control": MEDIA_CACHE_CONTROL,
		"content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
		etag: object.httpEtag,
		"x-content-type-options": "nosniff",
	});
	// A conditional request that matched: R2 returns the object without a body.
	if (!("body" in object) || !object.body) return new Response(null, { status: 304, headers });
	if (video) headers.set("accept-ranges", "bytes");
	if (request.method === "HEAD") {
		headers.set("content-length", String(object.size));
		return new Response(null, { status: 200, headers });
	}
	const part = video && request.headers.has("range") ? byteRange(object.range, object.size) : null;
	if (part) {
		headers.set("content-range", `bytes ${part.start}-${part.end}/${object.size}`);
		headers.set("content-length", String(part.end - part.start + 1));
		return new Response(object.body, { status: 206, headers });
	}
	return new Response(object.body, { status: 200, headers });
}

/** R2's returned range -> first and last byte, or null for the whole file. */
export function byteRange(range: MediaObjectHead["range"], size: number): { start: number; end: number } | null {
	if (!range || size <= 0) return null;
	if (range.suffix !== undefined) return { start: Math.max(0, size - range.suffix), end: size - 1 };
	const start = range.offset ?? 0;
	const end = range.length !== undefined ? Math.min(size, start + range.length) - 1 : size - 1;
	return start <= end ? { start, end } : null;
}
