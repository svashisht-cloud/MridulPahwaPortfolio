import type { Db } from "../data/queries";
import { IMAGE_WIDTHS, variantKey } from "../images";
import { videoObjectKey } from "./keys";

/** Renew the abandonment deadline before streaming each part. Published keys are immutable. */
export async function beginUpload(db: Db, key: string): Promise<"upload" | "saved" | "expired"> {
	const row = await db.prepare(`INSERT INTO media_cleanup (r2_key, due_at)
		SELECT ?1, unixepoch() + 86400 WHERE NOT EXISTS (SELECT 1 FROM referenced_photo_keys WHERE r2_key = ?1)
		ON CONFLICT(r2_key) DO UPDATE SET due_at = excluded.due_at WHERE state = 'waiting'
		RETURNING r2_key`).bind(key).first();
	if (row) return "upload";
	return await db.prepare("SELECT 1 FROM referenced_photo_keys WHERE r2_key = ?").bind(key).first() ? "saved" : "expired";
}

/** A request that finishes after cleanup was claimed can have written a fresh object.
 * Invalidate the old claim so the next drain removes it, even if the earlier drain is still running. */
export async function finishUpload(db: Db, key: string): Promise<boolean> {
	const expired = await db.prepare(`UPDATE media_cleanup SET state = 'deleting', lease = NULL, due_at = 0
		WHERE r2_key = ? AND state <> 'waiting' RETURNING r2_key`).bind(key).first();
	return !expired;
}

/** Upserts run in the same batch as the setting changes. The drain checks both settings and all media owners. */
export function queuePreviousSitePhotos(db: Db) {
	return db.prepare(`INSERT INTO media_cleanup (r2_key, due_at)
		SELECT DISTINCT r2_key, unixepoch() FROM site_photo_keys WHERE r2_key IS NOT NULL
		ON CONFLICT(r2_key) DO UPDATE SET due_at = excluded.due_at WHERE state = 'waiting'`);
}

type Storage = { MEDIA_BUCKET?: Pick<R2Bucket, "delete">; ORIGINALS_BUCKET?: Pick<R2Bucket, "delete"> };

/** Claim a bounded batch. Failed or interrupted deletes are retried after the ten-minute lease. */
export async function drainMediaCleanup(db: Db, storage: Storage): Promise<void> {
	const { MEDIA_BUCKET: media, ORIGINALS_BUCKET: originals } = storage;
	if (!media || !originals) throw new Error("Missing media cleanup bucket binding.");
	const lease = crypto.randomUUID();
	const [, claimed] = await db.batch([
		db.prepare(`DELETE FROM media_cleanup WHERE r2_key IN (
			SELECT q.r2_key FROM media_cleanup q WHERE q.state = 'waiting' AND q.due_at <= unixepoch()
			AND EXISTS (SELECT 1 FROM referenced_photo_keys r WHERE r.r2_key = q.r2_key)
			ORDER BY q.due_at LIMIT 200)`),
		db.prepare(`UPDATE media_cleanup SET state = 'deleting', lease = ?, due_at = unixepoch() + 600 WHERE r2_key IN (
			SELECT q.r2_key FROM media_cleanup q WHERE q.state <> 'retired' AND q.due_at <= unixepoch()
			AND NOT EXISTS (SELECT 1 FROM referenced_photo_keys r WHERE r.r2_key = q.r2_key)
			ORDER BY q.due_at LIMIT 200) RETURNING r2_key`).bind(lease),
	]);
	const keys = (claimed.results as { r2_key: string }[]).map((r) => r.r2_key);
	if (!keys.length) return;
	await Promise.all([
		// A key is a photo (two copies) or the home video (one file); deleting what isn't there is a no-op.
		media.delete(keys.flatMap((key) => (key.endsWith(".mp4") ? [videoObjectKey(key)] : IMAGE_WIDTHS.map((w) => variantKey(key, w))))),
		originals.delete(keys),
	]);
	await db.prepare(`UPDATE media_cleanup SET state = 'retired', lease = NULL WHERE lease = ?`).bind(lease).all();
}
