/**
 * PUT /api/admin/upload?target=<1200|2560|original|video>&key=<r2_key>
 *
 * The admin's browser sends each file here and the Worker streams it into R2
 * through the bucket binding: no presigned URLs, API token or CORS. The bytes
 * are never parsed, so CPU stays tiny. Runs in worker.ts (streamed) and from a
 * route handler under `next dev` (buffered). The caller checks admin auth first.
 */
import { isImageWidth, variantKey } from "../images";
import { HOME_VIDEO_LIMITS } from "../types";
import { SITE_ASSETS, parseUploadKey, videoObjectKey } from "./keys";

/** Workers Free/Pro reject request bodies over 100 MB anyway. */
export const MAX_ORIGINAL_BYTES = 100 * 1024 * 1024;
/** A 2560px web copy is a few MB; anything near this is a bug. */
export const MAX_VARIANT_BYTES = 20 * 1024 * 1024;

/** The home video: one MP4, stored as uploaded (the admin checks length and size first). */
export const MAX_VIDEO_BYTES = HOME_VIDEO_LIMITS.maxBytes;

export const ORIGINAL_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const VARIANT_TYPE = { webp: "image/webp", jpg: "image/jpeg" } as const;

export interface UploadTarget {
	key: string;
	bucket: "media" | "original";
	/** Where the object goes in its bucket. */
	objectKey: string;
	projectId: string;
	contentType: string;
	maxBytes: number;
}

export type ParseResult = { ok: true; target: UploadTarget } | { ok: false; status: number; error: string };

/** Validates the query and headers. Pure: no I/O. */
export function parseUploadRequest(url: URL, headers: Headers): ParseResult {
	const key = url.searchParams.get("key") ?? "";
	const which = url.searchParams.get("target") ?? "";
	const parsed = parseUploadKey(key);
	if (!parsed) return { ok: false, status: 400, error: "Bad key." };

	const contentType = (headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
	const lengthHeader = headers.get("content-length");
	const length = lengthHeader === null ? NaN : Number(lengthHeader);
	if (!Number.isInteger(length) || length <= 0) return { ok: false, status: 411, error: "Content-Length required." };

	// The video and the photo targets never share a key: .mp4 only as a video, and only there.
	if ((which === "video") !== (parsed.ext === "mp4")) return { ok: false, status: 400, error: "Bad target." };
	if (which === "video") {
		if (contentType !== "video/mp4") return { ok: false, status: 415, error: "The video must be an MP4." };
		if (length > MAX_VIDEO_BYTES) return { ok: false, status: 413, error: "The video is over 40 MB." };
		return {
			ok: true,
			target: { key, bucket: "media", objectKey: videoObjectKey(key), projectId: parsed.projectId, contentType, maxBytes: MAX_VIDEO_BYTES },
		};
	}

	if (which === "original") {
		if (!(ORIGINAL_TYPES as readonly string[]).includes(contentType)) {
			return { ok: false, status: 415, error: "Originals must be JPEG, PNG or WebP." };
		}
		if (length > MAX_ORIGINAL_BYTES) return { ok: false, status: 413, error: "Original is over 100 MB." };
		return {
			ok: true,
			target: { key, bucket: "original", objectKey: key, projectId: parsed.projectId, contentType, maxBytes: MAX_ORIGINAL_BYTES },
		};
	}

	const width = Number(which);
	if (!isImageWidth(width)) return { ok: false, status: 400, error: "Bad target." };
	if (contentType !== VARIANT_TYPE[parsed.ext as "webp" | "jpg"]) return { ok: false, status: 415, error: "Web copy type doesn't match its key." };
	if (length > MAX_VARIANT_BYTES) return { ok: false, status: 413, error: "Web copy is too large." };
	return {
		ok: true,
		target: {
			key,
			bucket: "media",
			objectKey: variantKey(key, width),
			projectId: parsed.projectId,
			contentType,
			maxBytes: MAX_VARIANT_BYTES,
		},
	};
}

/** Keeps a filename safe for R2 custom metadata (shown only in the dashboard). */
export function cleanFilename(name: string | null): string {
	if (!name) return "";
	let decoded = name;
	try {
		decoded = decodeURIComponent(name);
	} catch {
		// keep as sent
	}
	return decoded.replace(/[^\w .()-]/g, "_").slice(0, 200);
}

interface UploadDeps {
	finishUpload: (key: string) => Promise<boolean>;
	beginUpload: (key: string) => Promise<"upload" | "saved" | "expired">;
	media: R2Bucket | undefined;
	originals: R2Bucket | undefined;
	projectExists: (id: string) => Promise<boolean>;
	/** true in the Worker (stream straight to R2); false under `next dev`. */
	stream: boolean;
}

export async function handleUpload(request: Request, deps: UploadDeps): Promise<Response> {
	if (request.method !== "PUT") return Response.json({ error: "Use PUT." }, { status: 405, headers: { allow: "PUT" } });
	const parsed = parseUploadRequest(new URL(request.url), request.headers);
	if (!parsed.ok) return Response.json({ error: parsed.error }, { status: parsed.status });
	const { target } = parsed;

	const bucket = target.bucket === "media" ? deps.media : deps.originals;
	if (!bucket || !request.body) return Response.json({ error: "Storage isn't configured." }, { status: 503 });
	// Photos belong to an existing project; site assets (logos) to no project.
	if (target.projectId !== SITE_ASSETS && !(await deps.projectExists(target.projectId))) {
		return Response.json({ error: "Unknown project." }, { status: 404 });
	}

	const { key } = target;
	const status = await deps.beginUpload(key);
	if (status === "expired") return Response.json({ error: "This upload expired. Select the file again." }, { status: 409 });
	if (status === "saved") return Response.json({ ok: true, key: target.objectKey });

	const body = deps.stream ? request.body : await request.arrayBuffer();
	if (body instanceof ArrayBuffer && body.byteLength > target.maxBytes) {
		return Response.json({ error: "File is too large." }, { status: 413 });
	}
	const filename = cleanFilename(request.headers.get("x-filename"));
	await bucket.put(target.objectKey, body, {
		onlyIf: new Headers({ "if-none-match": "*" }),
		httpMetadata: { contentType: target.contentType },
		...(filename ? { customMetadata: { filename } } : {}),
	});
	if (!(await deps.finishUpload(key))) return Response.json({ error: "This upload expired. Select the file again." }, { status: 409 });
	return Response.json({ ok: true, key: target.objectKey });
}
