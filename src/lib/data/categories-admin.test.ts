import { beforeEach, describe, expect, it } from "vitest";
import { ConflictError, ValidationError, adminCategoryOverview, adminDeleteCategory, adminReorderCategories, adminUpdateCategory } from "./admin";
import { queryCategories, queryChrome } from "./queries";
import { createTestDb, type TestDb } from "./sqlite-test-db";

let db: TestDb;
beforeEach(() => {
	db = createTestDb();
});

const services = async () =>
	JSON.parse((await db.prepare(`SELECT value FROM settings WHERE key = 'services'`).first<{ value: string }>())!.value) as {
		id: string;
		categorySlug: string | null;
	}[];

describe("portfolio (category) admin", () => {
	it("lists every category with counts and a cover", async () => {
		const all = await adminCategoryOverview(db);
		expect(all.length).toBeGreaterThan(0);
		for (const c of all) {
			expect(c.projectCount).toBeGreaterThanOrEqual(c.publishedCount);
			if (c.publishedCount > 0) expect(c.cover).not.toBeNull();
		}
	});

	it("sets and clears a chosen cover, which the site uses", async () => {
		const [first] = await adminCategoryOverview(db);
		const photo = await db
			.prepare(
				`SELECT m.id FROM media m JOIN projects p ON p.id = m.project_id
				 WHERE p.category_id = ?1 AND p.status = 'published' AND m.kind = 'image' ORDER BY m.sort_order DESC LIMIT 1`,
			)
			.bind(first.id)
			.first<{ id: string }>();
		await adminUpdateCategory(db, first.id, { coverMediaId: photo!.id });
		const chosen = (await adminCategoryOverview(db)).find((c) => c.id === first.id)!;
		expect(chosen).toMatchObject({ autoCover: false, cover: { id: photo!.id } });
		expect((await queryCategories(db)).find((c) => c.id === first.id)!.cover!.id).toBe(photo!.id);

		await adminUpdateCategory(db, first.id, { coverMediaId: null });
		expect((await adminCategoryOverview(db)).find((c) => c.id === first.id)!.autoCover).toBe(true);
	});

	it("ignores a chosen cover from a draft project on the site", async () => {
		const [first] = await adminCategoryOverview(db);
		const draft = await db
			.prepare(`SELECT m.id FROM media m JOIN projects p ON p.id = m.project_id WHERE p.status = 'draft' AND m.kind = 'image' LIMIT 1`)
			.first<{ id: string }>();
		await adminUpdateCategory(db, first.id, { coverMediaId: draft!.id });
		expect((await queryCategories(db)).find((c) => c.id === first.id)!.cover!.id).not.toBe(draft!.id);
	});

	it("rejects an unknown cover", async () => {
		const [first] = await adminCategoryOverview(db);
		await expect(adminUpdateCategory(db, first.id, { coverMediaId: "nope" })).rejects.toBeInstanceOf(ValidationError);
	});

	it("renames and moves its address, keeping services linked", async () => {
		const wedding = (await adminCategoryOverview(db)).find((c) => c.slug === "wedding")!;
		expect((await services()).some((s) => s.categorySlug === "wedding")).toBe(true);
		const r = await adminUpdateCategory(db, wedding.id, { name: "Weddings", slug: "weddings", description: "Big days." });
		expect(r).toEqual({ before: "wedding", after: "weddings" });
		const after = (await adminCategoryOverview(db)).find((c) => c.id === wedding.id)!;
		expect(after).toMatchObject({ name: "Weddings", slug: "weddings", description: "Big days." });
		const svc = await services();
		expect(svc.some((s) => s.categorySlug === "wedding")).toBe(false);
		expect(svc.some((s) => s.categorySlug === "weddings")).toBe(true);
	});

	it("refuses an address another portfolio uses", async () => {
		const [a, b] = await adminCategoryOverview(db);
		await expect(adminUpdateCategory(db, a.id, { slug: b.slug })).rejects.toBeInstanceOf(ConflictError);
	});

	it("deletes one, keeping its projects without a portfolio", async () => {
		const wedding = (await adminCategoryOverview(db)).find((c) => c.slug === "wedding")!;
		expect(await adminDeleteCategory(db, wedding.id)).toBe("wedding");
		const left = await db.prepare(`SELECT COUNT(*) AS n FROM projects WHERE category_id = ?1`).bind(wedding.id).first<{ n: number }>();
		expect(left!.n).toBe(0);
		expect((await services()).some((s) => s.categorySlug === "wedding")).toBe(false);
		expect(await adminDeleteCategory(db, wedding.id)).toBeNull();
	});

	it("reorders the menu", async () => {
		const ids = (await adminCategoryOverview(db)).map((c) => c.id).reverse();
		await adminReorderCategories(db, ids);
		expect((await adminCategoryOverview(db)).map((c) => c.id)).toEqual(ids);
		const menu = (await queryChrome(db)).menuCategories.map((c) => c.slug);
		const slugs = (await adminCategoryOverview(db)).map((c) => c.slug);
		expect(menu).toEqual(slugs.filter((s) => menu.includes(s)));
	});
});

describe("videos", () => {
	it("adds a video at the end of a project, editable and never a cover", async () => {
		const { adminAddVideo, adminGetProject, adminUpdateMedia } = await import("./admin");
		const p = await db.prepare(`SELECT id FROM projects WHERE status = 'published' LIMIT 1`).first<{ id: string }>();
		const before = await adminGetProject(db, p!.id);
		const v = await adminAddVideo(db, p!.id, { id: "vid-1", youtubeId: "dQw4w9WgXcQ", title: "Film" });
		expect(v).toMatchObject({ kind: "youtube", youtubeId: "dQw4w9WgXcQ", title: "Film" });
		const after = await adminGetProject(db, p!.id);
		expect(after!.media.at(-1)!.id).toBe("vid-1");
		expect(after!.media.length).toBe(before!.media.length + 1);
		expect(await adminUpdateMedia(db, "vid-1", { title: "Highlights" })).toMatchObject({ title: "Highlights" });
		const { queryProjectCards } = await import("./queries");
		const card = (await queryProjectCards(db)).find((c) => c.id === p!.id);
		expect(card?.cover?.kind).toBe("image");
	});
});
