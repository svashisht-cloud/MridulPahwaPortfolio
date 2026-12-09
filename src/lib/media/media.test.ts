import { describe, expect, it } from "vitest";
import { SAMPLE_PROJECTS } from "../sample-data";
import { isServableKey, parseMediaPath, parseUploadKey, uploadKey } from "./keys";
import { MEDIA_CACHE_CONTROL, byteRange, serveMedia, type MediaObject, type MediaObjectHead, type MediaReader } from "./serve";
import { MAX_ORIGINAL_BYTES, cleanFilename, handleUpload, parseUploadRequest } from "./upload";

const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const KEY = `photos/p1/${UUID}.webp`;

describe("keys", () => {
	it("accepts every sample key and new upload keys", () => {
		for (const p of SAMPLE_PROJECTS) for (const m of p.media) if (m.kind === "image") expect(isServableKey(m.r2Key)).toBe(true);
		expect(isServableKey(KEY)).toBe(true);
	});

	it("refuses paths that escape photos/", () => {
		for (const k of ["photos/../x.jpg", "photos/a/../../b.jpg", "other/a/b.jpg", "photos/a/b/c.jpg", "photos//b.jpg", "photos/a/.env"]) {
			expect(isServableKey(k)).toBe(false);
		}
	});

	it("builds and parses upload keys", () => {
		expect(uploadKey("p1", UUID, "webp")).toBe(KEY);
		expect(parseUploadKey(KEY)).toEqual({ projectId: "p1", mediaId: UUID, ext: "webp" });
		expect(parseUploadKey(`photos/p1/${UUID}.png`)).toBeNull();
		expect(parseUploadKey("photos/p1/not-a-uuid.webp")).toBeNull();
	});

	it("parses /media paths with our two widths only", () => {
		expect(parseMediaPath(`/media/1200/${KEY}`)).toEqual({ width: 1200, key: KEY });
		expect(parseMediaPath(`/media/2560/${KEY}`)).toEqual({ width: 2560, key: KEY });
		expect(parseMediaPath(`/media/800/${KEY}`)).toBeNull();
		expect(parseMediaPath(`/media/1200/photos/%2E%2E/x.jpg`)).toBeNull();
		expect(parseMediaPath("/media/1200/%E0%A4%A")).toBeNull();
	});
});

function fakeBucket(objects: Record<string, { body: string; type: string; etag: string }>): MediaReader & { asked: string[] } {
	const asked: string[] = [];
	return {
		asked,
		async get(key, options) {
			asked.push(key);
			const o = objects[key];
			if (!o) return null;
			const head: MediaObjectHead = { httpEtag: o.etag, size: o.body.length, httpMetadata: { contentType: o.type } };
			if (options?.onlyIf?.get("if-none-match") === o.etag) return head;
			return { ...head, body: new Response(o.body).body! } satisfies MediaObject;
		},
	};
}

describe("serveMedia", () => {
	const bucket = fakeBucket({ [`1200/${KEY}`]: { body: "img", type: "image/webp", etag: '"e1"' } });
	const get = (path: string, headers: HeadersInit = {}, method = "GET") =>
		serveMedia(new Request(`https://x.test${path}`, { method, headers }), bucket, path);

	it("serves the stored web copy with an immutable cache header", async () => {
		const res = await get(`/media/1200/${KEY}`);
		expect(res.status).toBe(200);
		expect(await res.text()).toBe("img");
		expect(res.headers.get("cache-control")).toBe(MEDIA_CACHE_CONTROL);
		expect(res.headers.get("content-type")).toBe("image/webp");
		expect(res.headers.get("etag")).toBe('"e1"');
		expect(bucket.asked.at(-1)).toBe(`1200/${KEY}`);
	});

	it("answers a matching If-None-Match with 304", async () => {
		const res = await get(`/media/1200/${KEY}`, { "if-none-match": '"e1"' });
		expect(res.status).toBe(304);
	});

	it("404s for other widths, bad keys and missing objects, and never reads the original's key", async () => {
		expect((await get(`/media/800/${KEY}`)).status).toBe(404);
		expect((await get(`/media/2560/${KEY}`)).status).toBe(404);
		expect((await get(`/media/1200/../${KEY}`)).status).toBe(404);
		expect(bucket.asked.every((k) => /^(1200|2560)\//.test(k))).toBe(true);
	});

	it("rejects writes", async () => {
		expect((await get(`/media/1200/${KEY}`, {}, "POST")).status).toBe(405);
	});
});

describe("the home video", () => {
	const VIDEO = `photos/site/${UUID}.mp4`;
	const url = (q: Record<string, string>) => new URL(`https://x.test/api/admin/upload?${new URLSearchParams(q)}`);
	const h = (type: string, length: number) => new Headers({ "content-type": type, "content-length": String(length) });

	it("allows .mp4 keys only for a site video", () => {
		expect(parseUploadKey(VIDEO)).toEqual({ projectId: "site", mediaId: UUID, ext: "mp4" });
		expect(parseUploadKey(`photos/p1/${UUID}.mp4`)).toBeNull();
		expect(parseMediaPath(`/media/video/${VIDEO}`)).toEqual({ width: "video", key: VIDEO });
		expect(parseMediaPath(`/media/video/${KEY}`)).toBeNull();
		expect(parseMediaPath(`/media/1200/${VIDEO}`)).toBeNull();
	});

	it("uploads an MP4 of up to 40 MB to video/<key>, and nothing else there", () => {
		const r = parseUploadRequest(url({ target: "video", key: VIDEO }), h("video/mp4", 1000));
		expect(r).toMatchObject({ ok: true, target: { bucket: "media", objectKey: `video/${VIDEO}` } });
		expect(parseUploadRequest(url({ target: "video", key: VIDEO }), h("video/mp4", 41 * 1024 * 1024))).toMatchObject({ ok: false, status: 413 });
		expect(parseUploadRequest(url({ target: "video", key: VIDEO }), h("video/quicktime", 10))).toMatchObject({ ok: false, status: 415 });
		expect(parseUploadRequest(url({ target: "video", key: `photos/site/${UUID}.webp` }), h("video/mp4", 10))).toMatchObject({ ok: false, status: 400 });
		expect(parseUploadRequest(url({ target: "1200", key: VIDEO }), h("image/webp", 10))).toMatchObject({ ok: false, status: 400 });
		expect(parseUploadRequest(url({ target: "original", key: VIDEO }), h("image/jpeg", 10))).toMatchObject({ ok: false, status: 400 });
	});

	it("serves byte ranges of the video", async () => {
		let asked: { key: string; range?: string } | null = null;
		const reader: MediaReader = {
			async get(key, options) {
				asked = { key, range: options?.range?.get("range") ?? undefined };
				return { httpEtag: '"v"', size: 1000, httpMetadata: { contentType: "video/mp4" }, range: { offset: 100, length: 50 }, body: new Response("x".repeat(50)).body! };
			},
		};
		const path = `/media/video/${VIDEO}`;
		const res = await serveMedia(new Request(`https://x.test${path}`, { headers: { range: "bytes=100-149" } }), reader, path);
		expect(asked).toEqual({ key: `video/${VIDEO}`, range: "bytes=100-149" });
		expect(res.status).toBe(206);
		expect(res.headers.get("content-range")).toBe("bytes 100-149/1000");
		expect(res.headers.get("accept-ranges")).toBe("bytes");
		expect(byteRange({ suffix: 200 }, 1000)).toEqual({ start: 800, end: 999 });
		expect(byteRange({ offset: 900 }, 1000)).toEqual({ start: 900, end: 999 });
	});
});

describe("parseUploadRequest", () => {
	const url = (q: Record<string, string>) => new URL(`https://x.test/api/admin/upload?${new URLSearchParams(q)}`);
	const h = (type: string, length: number | null) => new Headers({ "content-type": type, ...(length === null ? {} : { "content-length": String(length) }) });

	it("routes web copies to the media bucket under their width", () => {
		const r = parseUploadRequest(url({ target: "2560", key: KEY }), h("image/webp", 1000));
		expect(r).toMatchObject({ ok: true, target: { bucket: "media", objectKey: `2560/${KEY}`, projectId: "p1" } });
	});

	it("routes originals to the originals bucket under the plain key", () => {
		const r = parseUploadRequest(url({ target: "original", key: KEY }), h("image/png", 1000));
		expect(r).toMatchObject({ ok: true, target: { bucket: "original", objectKey: KEY, contentType: "image/png" } });
	});

	it("rejects bad targets, types, sizes and keys", () => {
		expect(parseUploadRequest(url({ target: "800", key: KEY }), h("image/webp", 10))).toMatchObject({ ok: false, status: 400 });
		expect(parseUploadRequest(url({ target: "1200", key: KEY }), h("image/jpeg", 10))).toMatchObject({ ok: false, status: 415 });
		expect(parseUploadRequest(url({ target: "original", key: KEY }), h("image/gif", 10))).toMatchObject({ ok: false, status: 415 });
		expect(parseUploadRequest(url({ target: "original", key: KEY }), h("image/jpeg", MAX_ORIGINAL_BYTES + 1))).toMatchObject({
			ok: false,
			status: 413,
		});
		expect(parseUploadRequest(url({ target: "1200", key: KEY }), h("image/webp", 21 * 1024 * 1024))).toMatchObject({ ok: false, status: 413 });
		expect(parseUploadRequest(url({ target: "original", key: KEY }), h("image/jpeg", null))).toMatchObject({ ok: false, status: 411 });
		expect(parseUploadRequest(url({ target: "original", key: "photos/../x.webp" }), h("image/jpeg", 10))).toMatchObject({
			ok: false,
			status: 400,
		});
	});

	it("cleans filenames for metadata", () => {
		expect(cleanFilename(encodeURIComponent("Shoot 01 (final).JPG"))).toBe("Shoot 01 (final).JPG");
		expect(cleanFilename("a\nb\u0000c")).toBe("a_b_c");
	});
});

describe("handleUpload", () => {
	it("stores into the right bucket after checking the project", async () => {
		const puts: { bucket: string; key: string; type?: string }[] = [];
		const bucket = (name: string) =>
			({
				put: async (key: string, _body: unknown, opts?: { httpMetadata?: { contentType?: string } }) => {
					puts.push({ bucket: name, key, type: opts?.httpMetadata?.contentType });
					return null;
				},
			}) as unknown as R2Bucket;
		const deps = { finishUpload: async () => true, beginUpload: async () => "upload" as const, media: bucket("media"), originals: bucket("originals"), stream: false, projectExists: async (id: string) => id === "p1" };
		const req = (key: string, target: string) =>
			new Request(`https://x.test/api/admin/upload?target=${target}&key=${encodeURIComponent(key)}`, {
				method: "PUT",
				headers: { "content-type": target === "original" ? "image/jpeg" : "image/webp", "content-length": "3" },
				body: "abc",
			});

		expect((await handleUpload(req(KEY, "1200"), deps)).status).toBe(200);
		expect((await handleUpload(req(KEY, "original"), deps)).status).toBe(200);
		expect(puts).toEqual([
			{ bucket: "media", key: `1200/${KEY}`, type: "image/webp" },
			{ bucket: "originals", key: KEY, type: "image/jpeg" },
		]);
		expect((await handleUpload(req(KEY.replace("p1", "p2"), "1200"), deps)).status).toBe(404);
		// Site assets (logos) need no project row.
		expect((await handleUpload(req(KEY.replace("p1", "site"), "1200"), deps)).status).toBe(200);
		expect(puts.at(-1)).toEqual({ bucket: "media", key: `1200/${KEY.replace("p1", "site")}`, type: "image/webp" });
	});
});
