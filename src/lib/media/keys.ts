/**
 * Storage keys for photos. One `r2_key` names a photo everywhere:
 *   MEDIA_BUCKET      1200/<r2_key>, 2560/<r2_key>   (web copies, made in the browser)
 *   ORIGINALS_BUCKET  <r2_key>                        (the uploaded original, private)
 * Uploaded photos use `photos/<projectId>/<mediaId>.<webp|jpg>`; the extension is
 * the web copies' format, whatever the original's format was.
 */
import { isImageWidth, type ImageWidth } from "../images";

/** Any key we are willing to serve: `photos/<segment>/<file>`, no dot-segments. */
const SERVABLE_KEY = /^photos\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;

/**
 * Site assets (the "Trusted by" logos) live under `photos/site/…`: uploaded
 * like photos but with no project or media row. No project may use this id.
 */
export const SITE_ASSETS = "site";

/** Keys the admin may create. */
const UPLOAD_KEY = /^photos\/([A-Za-z0-9_-]{1,64})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webp|jpg)$/;

export function isServableKey(key: string): boolean {
	return SERVABLE_KEY.test(key) && !key.includes("..");
}

export function parseUploadKey(key: string): { projectId: string; mediaId: string; ext: "webp" | "jpg" } | null {
	const m = UPLOAD_KEY.exec(key);
	return m ? { projectId: m[1], mediaId: m[2], ext: m[3] as "webp" | "jpg" } : null;
}

export function uploadKey(projectId: string, mediaId: string, ext: "webp" | "jpg"): string {
	return `photos/${projectId}/${mediaId}.${ext}`;
}

/** `/media/<width>/<key>` -> its parts, or null if it isn't a valid media path. */
export function parseMediaPath(pathname: string): { width: ImageWidth; key: string } | null {
	const m = /^\/media\/(\d+)\/(.+)$/.exec(pathname);
	if (!m) return null;
	const width = Number(m[1]);
	let key: string;
	try {
		key = decodeURIComponent(m[2]);
	} catch {
		return null;
	}
	if (!isImageWidth(width) || !isServableKey(key)) return null;
	return { width, key };
}
