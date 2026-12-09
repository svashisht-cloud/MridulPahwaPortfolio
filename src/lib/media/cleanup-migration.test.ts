import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

/**
 * 0004 must leave the same schema whether 0003 ran as the early draft (the
 * remote D1) or as the final file (local and fresh databases).
 */
const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");
const migration = (f: string) => read("migrations", f);

function build(third: string) {
	const db = new DatabaseSync(":memory:");
	db.exec("PRAGMA foreign_keys = ON;");
	db.exec(migration("0001_init.sql"));
	db.exec(migration("0002_reviews.sql"));
	db.exec(third);
	return db;
}

const schema = (db: DatabaseSync) =>
	db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name")
		.all() as { type: string; name: string; tbl_name: string; sql: string }[];

const fixed = (db: DatabaseSync) => {
	db.exec(migration("0004_media_cleanup_repair.sql"));
	return db;
};

describe("0004_media_cleanup_repair", () => {
	const draft = () => build(read("src/lib/media/fixtures/0003-remote-draft.sql"));
	const final = () => build(migration("0003_media_cleanup.sql"));

	it("the fixture really is the broken draft", () => {
		const cols = draft().prepare("SELECT name FROM pragma_table_info('media_cleanup')").all().map((r) => (r as { name: string }).name);
		expect(cols).not.toContain("lease");
	});

	it("gives the draft and the final 0003 the same schema", () => {
		expect(schema(fixed(draft()))).toEqual(schema(fixed(final())));
	});

	it("leaves a final-0003 database as 0003 defined it", () => {
		const after = schema(fixed(final())).map((r) => [r.type, r.name]);
		const before = schema(final()).map((r) => [r.type, r.name]);
		expect(after).toEqual(before);
	});

	it("keeps queued rows, and drops only the transient lease", () => {
		const db = final();
		db.exec(`INSERT INTO media_cleanup (r2_key, state, lease, due_at) VALUES
			('photos/a/1.webp', 'waiting', NULL, 10), ('photos/a/2.webp', 'deleting', 'L1', 20)`);
		fixed(db);
		expect(db.prepare("SELECT r2_key, state, lease, due_at FROM media_cleanup ORDER BY r2_key").all().map((r) => ({ ...(r as object) })))
			.toEqual([
				{ r2_key: "photos/a/1.webp", state: "waiting", lease: null, due_at: 10 },
				{ r2_key: "photos/a/2.webp", state: "deleting", lease: null, due_at: 20 },
			]);
	});

	it("on the draft: the lease column and 'removed' state work, and a deleted photo is queued as removed", () => {
		const db = fixed(draft());
		db.exec(`INSERT INTO categories (id, slug, name, created_at) VALUES ('c', 'c', 'C', 'now');
			INSERT INTO projects (id, slug, title, created_at, updated_at) VALUES ('p', 'p', 'P', 'now', 'now');
			INSERT INTO media (id, project_id, kind, r2_key, width, height, created_at) VALUES ('m', 'p', 'image', 'photos/p/m.webp', 10, 10, 'now');
			DELETE FROM media WHERE id = 'm';
			UPDATE media_cleanup SET lease = 'x' WHERE r2_key = 'photos/p/m.webp';`);
		expect({ ...(db.prepare("SELECT state, lease FROM media_cleanup WHERE r2_key = 'photos/p/m.webp'").get() as object) })
			.toEqual({ state: "removed", lease: "x" });
	});
});

describe("0005_home_video", () => {
	const VIDEO = "photos/site/9b2c1e7a-4f3d-4a8e-9c1b-2d3e4f5a6b7c.mp4";
	const POSTER = "photos/site/3a1f0c9e-8d7b-4c6a-b5e4-f3d2c1b0a998.webp";
	const live = () => {
		// The remote D1's history: the draft 0003, the repair, then this.
		const db = fixed(build(read("src/lib/media/fixtures/0003-remote-draft.sql")));
		db.exec(migration("0005_home_video.sql"));
		return db;
	};
	const referenced = (db: DatabaseSync) =>
		(db.prepare("SELECT r2_key FROM referenced_photo_keys WHERE r2_key LIKE 'photos/site/%' ORDER BY r2_key").all() as { r2_key: string }[]).map(
			(r) => r.r2_key,
		);

	it("applies on the remote's history, and the video's files count as in use", () => {
		const db = live();
		db.exec(`INSERT INTO settings (key, value) VALUES ('home_video', '${JSON.stringify({ video: { r2Key: VIDEO }, poster: { r2Key: POSTER } })}')`);
		expect(referenced(db)).toEqual(["photos/site/mridul.jpg", POSTER, VIDEO].sort());
	});

	it("still counts logos and the About photo, and ignores a malformed setting", () => {
		const db = live();
		db.exec(`INSERT INTO settings (key, value) VALUES
			('trusted', '{"items":[{"logo":{"r2Key":"photos/site/logo.webp"}}]}'),
			('about_photo', '{"r2Key":"photos/site/me.webp"}'),
			('home_video', '{oops')`);
		expect(referenced(db)).toEqual(["photos/site/logo.webp", "photos/site/me.webp", "photos/site/mridul.jpg"]);
	});

	it("refuses saving a video whose file was already deleted", () => {
		const db = live();
		db.exec(`INSERT INTO media_cleanup (r2_key, state, due_at) VALUES ('${VIDEO}', 'retired', 0)`);
		expect(() =>
			db.exec(`INSERT INTO settings (key, value) VALUES ('home_video', '${JSON.stringify({ video: { r2Key: VIDEO }, poster: { r2Key: POSTER } })}')`),
		).toThrow(/Photo has expired/);
	});
});
