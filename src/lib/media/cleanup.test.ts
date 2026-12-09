import { beforeEach, describe, expect, it } from "vitest";
import { adminAddImage, adminDeleteMedia, adminGetSettings, adminSetSettings } from "../data/admin";
import { createTestDb, type TestDb } from "../data/sqlite-test-db";
import { beginUpload, drainMediaCleanup, finishUpload } from "./cleanup";

let db: TestDb;
beforeEach(() => {
	db = createTestDb();
});

/** A stand-in R2 bucket that records deletes, and can be told to fail. */
function fakeBucket() {
	const deleted: string[] = [];
	const bucket = {
		deleted,
		fail: false,
		async delete(keys: string | string[]) {
			if (bucket.fail) throw new Error("R2 is down");
			deleted.push(...(Array.isArray(keys) ? keys : [keys]));
		},
	};
	return bucket;
}

function storage() {
	const media = fakeBucket();
	const originals = fakeBucket();
	return { media, originals, env: { MEDIA_BUCKET: media, ORIGINALS_BUCKET: originals } };
}

const queueRow = (key: string) =>
	db.sqlite.prepare("SELECT state, due_at - unixepoch() AS due_in FROM media_cleanup WHERE r2_key = ?").get(key) as
		| { state: string; due_in: number }
		| undefined;

/** Moves a queued key's deadline into the past, as if time had passed. */
const makeDue = (key: string) => db.sqlite.prepare("UPDATE media_cleanup SET due_at = unixepoch() - 1 WHERE r2_key = ?").all(key);

const PROJECT = "sample-city-in-may";
const newKey = (id: string) => `photos/${PROJECT}/${id}.webp`;
const UUID_A = "0f8fad5b-d9cb-469f-a165-70867728950e";
const UUID_B = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const LOGO = "photos/site/1b4e28ba-2fa1-11d2-883f-0016d3cca427.webp";

const image = (id: string) => ({ id, r2Key: newKey(id), width: 3000, height: 2000, blurData: null, alt: null });

/** The key of a sample photo that isn't its project's only photo. */
function samplePhoto(): { id: string; r2Key: string } {
	return db.sqlite.prepare("SELECT id, r2_key AS r2Key FROM media WHERE project_id = ? AND kind = 'image' ORDER BY sort_order DESC LIMIT 1").get(PROJECT) as {
		id: string;
		r2Key: string;
	};
}

describe("beginUpload", () => {
	it("reserves a new key for 24 hours, and renews it on each part", async () => {
		expect(await beginUpload(db, newKey(UUID_A))).toBe("upload");
		expect(queueRow(newKey(UUID_A))).toMatchObject({ state: "waiting" });
		expect(queueRow(newKey(UUID_A))!.due_in).toBeGreaterThan(86_000);
		makeDue(newKey(UUID_A));
		expect(await beginUpload(db, newKey(UUID_A))).toBe("upload");
		expect(queueRow(newKey(UUID_A))!.due_in).toBeGreaterThan(86_000);
	});

	it("says 'saved' for a key a photo already uses, without queueing it", async () => {
		const { r2Key } = samplePhoto();
		expect(await beginUpload(db, r2Key)).toBe("saved");
		expect(queueRow(r2Key)).toBeUndefined();
	});

	it("says 'expired' for a key whose files were deleted", async () => {
		await beginUpload(db, newKey(UUID_A));
		db.sqlite.prepare("UPDATE media_cleanup SET state = 'retired' WHERE r2_key = ?").all(newKey(UUID_A));
		expect(await beginUpload(db, newKey(UUID_A))).toBe("expired");
	});
});

describe("drainMediaCleanup", () => {
	it("deletes a deleted photo's web copies and original, then retires the key", async () => {
		const photo = samplePhoto();
		await adminDeleteMedia(db, photo.id);
		expect(queueRow(photo.r2Key)).toMatchObject({ state: "removed" }); // queued by the trigger
		expect(await beginUpload(db, photo.r2Key)).toBe("expired");
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted.sort()).toEqual([`1200/${photo.r2Key}`, `2560/${photo.r2Key}`]);
		expect(s.originals.deleted).toEqual([photo.r2Key]);
		expect(queueRow(photo.r2Key)).toMatchObject({ state: "retired" });
	});

	it("refuses to save a photo row for a key that has been deleted", async () => {
		await beginUpload(db, newKey(UUID_A));
		makeDue(newKey(UUID_A));
		await drainMediaCleanup(db, storage().env);
		expect(queueRow(newKey(UUID_A))).toMatchObject({ state: "retired" });
		await expect(adminAddImage(db, PROJECT, image(UUID_A))).rejects.toThrow(/Photo has expired/);
	});

	it("deletes an abandoned upload once its deadline passes, and not before", async () => {
		await beginUpload(db, newKey(UUID_A));
		const early = storage();
		await drainMediaCleanup(db, early.env);
		expect(early.originals.deleted).toEqual([]);
		makeDue(newKey(UUID_A));
		const late = storage();
		await drainMediaCleanup(db, late.env);
		expect(late.originals.deleted).toEqual([newKey(UUID_A)]);
	});

	it("keeps a finished upload: its queue row is dropped and nothing is deleted", async () => {
		await beginUpload(db, newKey(UUID_A));
		await adminAddImage(db, PROJECT, image(UUID_A));
		makeDue(newKey(UUID_A));
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted).toEqual([]);
		expect(s.originals.deleted).toEqual([]);
		expect(queueRow(newKey(UUID_A))).toBeUndefined();
	});

	it("retries a failed delete after the ten-minute lease", async () => {
		await beginUpload(db, newKey(UUID_A));
		makeDue(newKey(UUID_A));
		const failing = storage();
		failing.media.fail = true;
		await expect(drainMediaCleanup(db, failing.env)).rejects.toThrow("R2 is down");
		expect(queueRow(newKey(UUID_A))).toMatchObject({ state: "deleting" });
		expect(queueRow(newKey(UUID_A))!.due_in).toBeGreaterThan(500);

		// Within the lease, nothing is claimed again.
		const tooSoon = storage();
		await drainMediaCleanup(db, tooSoon.env);
		expect(tooSoon.originals.deleted).toEqual([]);

		makeDue(newKey(UUID_A));
		const retry = storage();
		await drainMediaCleanup(db, retry.env);
		expect(retry.originals.deleted).toEqual([newKey(UUID_A)]);
		expect(queueRow(newKey(UUID_A))).toMatchObject({ state: "retired" });
	});

	it("never touches photos that are still used, or files it never queued", async () => {
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted).toEqual([]);
		expect(s.originals.deleted).toEqual([]);
	});

	it("reclaims a late upload even when an older delete finishes afterwards", async () => {
		const key = newKey(UUID_A);
		await beginUpload(db, key);
		expect(await finishUpload(db, key)).toBe(true);
		makeDue(key);
		const s = storage();
		await drainMediaCleanup(db, {
			...s.env,
			ORIGINALS_BUCKET: { delete: async () => { expect(await finishUpload(db, key)).toBe(false); } },
		});
		expect(queueRow(key)).toMatchObject({ state: "deleting" });
		await drainMediaCleanup(db, s.env);
		expect(s.originals.deleted).toEqual([key]);
		expect(queueRow(key)).toMatchObject({ state: "retired" });
	});

	it("needs both bucket bindings", async () => {
		await expect(drainMediaCleanup(db, { MEDIA_BUCKET: fakeBucket() })).rejects.toThrow(/binding/);
	});
});

describe("site photos (logos and the About photo)", () => {
	const withLogo = (logo: string | null) => ({
		heading: "Trusted by",
		items: [{ id: "a", name: "The Grand", url: null, logo: logo ? { r2Key: logo, width: 600, height: 200 } : null }],
	});

	it("a logo taken out is deleted; one still shown is kept", async () => {
		await adminSetSettings(db, { trusted: withLogo(LOGO) });
		const kept = storage();
		await adminSetSettings(db, { trusted: { ...withLogo(LOGO), heading: "Worked with" } });
		await drainMediaCleanup(db, kept.env);
		expect(kept.originals.deleted).toEqual([]);

		await adminSetSettings(db, { trusted: withLogo(null) });
		const gone = storage();
		await drainMediaCleanup(db, gone.env);
		expect(gone.media.deleted.sort()).toEqual([`1200/${LOGO}`, `2560/${LOGO}`]);
		expect(queueRow(LOGO)).toMatchObject({ state: "retired" });
	});

	it("a deleted logo can't be saved into the settings again", async () => {
		await adminSetSettings(db, { trusted: withLogo(LOGO) });
		await adminSetSettings(db, { trusted: withLogo(null) });
		await drainMediaCleanup(db, storage().env);
		await expect(adminSetSettings(db, { trusted: withLogo(LOGO) })).rejects.toThrow(/Photo has expired/);
		expect((await adminGetSettings(db)).settings.trusted.items[0].logo).toBeNull();
	});

	it("a project photo used as the About photo is not deleted when the About photo changes", async () => {
		const photo = samplePhoto();
		await adminSetSettings(db, { aboutPhoto: { r2Key: photo.r2Key, width: 3000, height: 2000, focusX: 50, focusY: 50 } });
		await adminSetSettings(db, { aboutPhoto: null });
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.originals.deleted).toEqual([]);
	});

	it("the built-in About photo is never deleted", async () => {
		await adminSetSettings(db, { aboutPhoto: { r2Key: "photos/site/mridul.jpg", width: 1147, height: 772, focusX: 50, focusY: 50 } });
		await adminSetSettings(db, { aboutPhoto: null });
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.originals.deleted).toEqual([]);
	});
});

describe("the home video", () => {
	const VIDEO = "photos/site/9b2c1e7a-4f3d-4a8e-9c1b-2d3e4f5a6b7c.mp4";
	const POSTER = "photos/site/3a1f0c9e-8d7b-4c6a-b5e4-f3d2c1b0a998.webp";
	const VIDEO_2 = "photos/site/5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a.mp4";
	const homeVideo = (video = VIDEO) => ({
		video: { r2Key: video, width: 1920, height: 1080, duration: 20 },
		poster: { r2Key: POSTER, width: 1920, height: 1080 },
		caption: "",
		heading: "",
		text: "",
		sound: false,
		enabled: true,
	});

	it("keeps a saved video past the 24-hour upload deadline", async () => {
		for (const key of [VIDEO, POSTER]) {
			expect(await beginUpload(db, key)).toBe("upload");
			expect(await finishUpload(db, key)).toBe(true);
		}
		await adminSetSettings(db, { homeVideo: homeVideo() });
		makeDue(VIDEO);
		makeDue(POSTER);
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted).toEqual([]);
		expect(await beginUpload(db, VIDEO)).toBe("saved");
	});

	it("deletes a replaced video's file, keeping the poster still in use", async () => {
		await adminSetSettings(db, { homeVideo: homeVideo() });
		await adminSetSettings(db, { homeVideo: homeVideo(VIDEO_2) });
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted).toEqual([`video/${VIDEO}`]);
		expect(queueRow(VIDEO)).toMatchObject({ state: "retired" });
	});

	it("deletes the video and its poster when it is removed, and refuses it afterwards", async () => {
		await adminSetSettings(db, { homeVideo: homeVideo() });
		await adminSetSettings(db, { homeVideo: null });
		const s = storage();
		await drainMediaCleanup(db, s.env);
		expect(s.media.deleted.sort()).toEqual([`1200/${POSTER}`, `2560/${POSTER}`, `video/${VIDEO}`].sort());
		await expect(adminSetSettings(db, { homeVideo: homeVideo() })).rejects.toThrow(/Photo has expired/);
	});
});

describe("adminAddImage retries", () => {
	it("saving the same upload twice returns the same row instead of failing", async () => {
		const first = await adminAddImage(db, PROJECT, image(UUID_B));
		const again = await adminAddImage(db, PROJECT, image(UUID_B));
		expect(again.id).toBe(first.id);
		const { n } = db.sqlite.prepare("SELECT COUNT(*) AS n FROM media WHERE id = ?").get(UUID_B) as { n: number };
		expect(n).toBe(1);
	});
});
