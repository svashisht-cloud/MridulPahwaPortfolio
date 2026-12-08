import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_CATEGORIES, SAMPLE_HERO, SAMPLE_PROJECTS, SAMPLE_SETTINGS } from "../sample-data";
import {
	queryCategories,
	queryCategory,
	queryChrome,
	queryHome,
	queryHomeSlides,
	queryProject,
	queryProjectCards,
	queryProjectSlugs,
	querySearchIndex,
	querySettings,
} from "./queries";
import { createTestDb, type TestDb } from "./sqlite-test-db";
import { buildSeedSql } from "./seed-sql";

const published = SAMPLE_PROJECTS.filter((p) => p.status === "published").sort((a, b) => a.sortOrder - b.sortOrder);
const draft = SAMPLE_PROJECTS.find((p) => p.status === "draft")!;

let db: TestDb;
beforeEach(() => {
	db = createTestDb();
});

describe("seeded rows read back as the same app objects", () => {
	it("can reseed an existing sample database after a photo is retired", async () => {
		const project = published.find((p) => p.media.some((m) => m.kind === "image"))!;
		const photo = project.media.find((m) => m.kind === "image")!;
		db.sqlite.prepare("DELETE FROM media WHERE id = ?").all(photo.id);
		db.sqlite.prepare("UPDATE media_cleanup SET state = 'retired' WHERE r2_key = ?").all(photo.r2Key);
		db.sqlite.exec(buildSeedSql({ categories: SAMPLE_CATEGORIES, projects: SAMPLE_PROJECTS, settings: SAMPLE_SETTINGS }));
		expect((await queryProject(db, project.slug))?.project).toEqual(project);
		expect(db.sqlite.prepare("SELECT 1 FROM media_cleanup WHERE r2_key = ?").get(photo.r2Key)).toBeUndefined();
	});

	it("round-trips every published project and its media exactly", async () => {
		for (const p of published) {
			const res = await queryProject(db, p.slug);
			expect(res?.project).toEqual(p);
		}
	});

	it("round-trips settings", async () => {
		expect(await querySettings(db)).toEqual(SAMPLE_SETTINGS);
	});
});

describe("published only", () => {
	it("never returns a draft", async () => {
		expect(await queryProject(db, draft.slug)).toBeNull();
		expect((await queryProjectSlugs(db)).includes(draft.slug)).toBe(false);
		expect((await queryProjectCards(db)).some((c) => c.slug === draft.slug)).toBe(false);
		expect((await querySearchIndex(db)).some((e) => e.slug === draft.slug)).toBe(false);
	});

	it("returns null for an unknown slug", async () => {
		expect(await queryProject(db, "nope")).toBeNull();
		expect(await queryCategory(db, "nope")).toBeNull();
	});

	it("drops a category whose projects are all unpublished", async () => {
		db.sqlite.exec("UPDATE projects SET status = 'draft' WHERE category_id = 'cat-wedding'");
		expect(await queryCategory(db, "wedding")).toBeNull();
		expect((await queryCategories(db)).map((c) => c.slug)).not.toContain("wedding");
	});
});

describe("project page", () => {
	it("is one round trip and returns three other published projects, wrapping", async () => {
		for (const p of published) {
			db.trips = 0;
			const res = await queryProject(db, p.slug);
			expect(db.trips).toBe(1);
			const i = published.indexOf(p);
			const expected = [...published.slice(i + 1), ...published.slice(0, i)].slice(0, 3).map((r) => r.slug);
			expect(res!.related.map((r) => r.slug)).toEqual(expected);
		}
	});
});

describe("cards, home and categories", () => {
	it("lists published projects in sort order, with the chosen cover", async () => {
		const cards = await queryProjectCards(db);
		expect(cards.map((c) => c.slug)).toEqual(published.map((p) => p.slug));
		for (const c of cards) {
			const p = published.find((x) => x.slug === c.slug)!;
			expect(c.cover?.id).toBe(p.coverMediaId);
			expect(c.category?.slug).toBe(p.category?.slug);
		}
	});

	it("falls back to the first photo when the cover is unset or not a photo of this project", async () => {
		db.sqlite.exec("UPDATE projects SET cover_media_id = NULL WHERE slug = 'city-in-may'");
		db.sqlite.exec("UPDATE projects SET cover_media_id = 'sample-late-summer-light-yt' WHERE slug = 'late-summer-light'");
		const cards = await queryProjectCards(db);
		expect(cards.find((c) => c.slug === "city-in-may")!.cover!.id).toBe("sample-city-in-may-m1");
		expect(cards.find((c) => c.slug === "late-summer-light")!.cover!.id).toBe("sample-late-summer-light-m1");
	});

	it("home: featured only, in home order, then sort order", async () => {
		expect((await queryHomeSlides(db)).map((s) => s.slug)).toEqual(published.map((p) => p.slug));
		db.sqlite.exec("UPDATE projects SET featured = 0 WHERE slug = 'city-in-may'");
		db.sqlite.exec("UPDATE projects SET home_order = -1 WHERE slug = 'harbour-days'");
		db.sqlite.exec("UPDATE projects SET home_order = NULL WHERE slug = 'late-summer-light'");
		const slugs = (await queryHomeSlides(db)).map((s) => s.slug);
		expect(slugs[0]).toBe("harbour-days");
		expect(slugs.at(-1)).toBe("late-summer-light");
		expect(slugs).not.toContain("city-in-may");
	});

	it("categories: order, counts, and covers (explicit, else first project's)", async () => {
		const cats = await queryCategories(db);
		expect(cats.map((c) => c.slug)).toEqual(["editorial", "portrait", "commercial", "wedding"]);
		expect(cats.map((c) => c.projectCount)).toEqual([2, 2, 1, 1]);
		expect(cats[0].cover?.id).toBe("sample-late-summer-light-m1");
		db.sqlite.exec("UPDATE categories SET cover_media_id = 'sample-winter-notes-m2' WHERE slug = 'editorial'");
		db.sqlite.exec("UPDATE categories SET cover_media_id = NULL WHERE slug = 'portrait'");
		const after = await queryCategories(db);
		expect(after[0].cover?.id).toBe("sample-winter-notes-m2");
		expect(after[1].cover?.id).toBe(published.find((p) => p.category?.slug === "portrait")!.coverMediaId);
	});

	it("category page: one round trip, its projects only", async () => {
		db.trips = 0;
		const res = await queryCategory(db, "editorial");
		expect(db.trips).toBe(1);
		expect(res!.category.name).toBe("Editorial");
		expect(res!.projects.map((p) => p.slug)).toEqual(["late-summer-light", "winter-notes"]);
		for (const p of res!.projects) expect(p.peek.length).toBeGreaterThan(0);
	});

	it("cards peek at up to 3 more photos, in order, never the cover or a video", async () => {
		db.trips = 0;
		const cards = await queryProjectCards(db);
		expect(db.trips).toBe(1);
		for (const c of cards) {
			const p = published.find((x) => x.slug === c.slug)!;
			const expected = p.media
				.filter((m) => m.kind === "image" && m.id !== c.cover?.id)
				.sort((a, b) => a.sortOrder - b.sortOrder)
				.slice(0, 3)
				.map((m) => m.id);
			// The query reads the first 4 photos and drops the cover, so a cover further down leaves 4 to pick from.
			expect(c.peek.length).toBeLessThanOrEqual(3);
			expect(c.peek.every((m) => m.kind === "image" && m.id !== c.cover?.id)).toBe(true);
			if (p.media.findIndex((m) => m.id === c.cover?.id) < 4) expect(c.peek.map((m) => m.id)).toEqual(expected);
		}
	});
});

describe("home film strip", () => {
	it("takes photos round-robin from featured projects, in home order, within the same round trip", async () => {
		db.trips = 0;
		const { strip, slides } = await queryHome(db);
		expect(db.trips).toBe(1);
		expect(strip.length).toBeGreaterThan(0);
		expect(strip.length).toBeLessThanOrEqual(12);
		// First pass: one photo per featured project, in home order.
		expect(strip.slice(0, slides.length).map((f) => f.project.slug)).toEqual(slides.slice(0, 12).map((s) => s.slug));
		const perProject = new Map<string, number>();
		for (const f of strip) perProject.set(f.project.slug, (perProject.get(f.project.slug) ?? 0) + 1);
		expect(Math.max(...perProject.values())).toBeLessThanOrEqual(3);
	});

	it("leaves out projects that aren't featured", async () => {
		db.sqlite.exec("UPDATE projects SET featured = 0 WHERE slug = 'city-in-may'");
		expect((await queryHome(db)).strip.some((f) => f.project.slug === "city-in-may")).toBe(false);
	});
});

describe("site frame and home hero", () => {
	it("chrome: settings plus categories with published work, in one round trip", async () => {
		db.trips = 0;
		const { settings, menuCategories } = await queryChrome(db);
		expect(db.trips).toBe(1);
		expect(settings).toEqual(SAMPLE_SETTINGS);
		expect(menuCategories).toEqual([
			{ slug: "editorial", name: "Editorial" },
			{ slug: "portrait", name: "Portrait" },
			{ slug: "commercial", name: "Commercial" },
			{ slug: "wedding", name: "Wedding" },
		]);
		db.sqlite.exec("UPDATE projects SET status = 'draft' WHERE category_id = 'cat-wedding'");
		expect((await queryChrome(db)).menuCategories.map((c) => c.slug)).not.toContain("wedding");
	});

	it("hero: the chosen photos, in order, in one round trip", async () => {
		db.trips = 0;
		const { hero } = await queryHome(db);
		expect(db.trips).toBe(1);
		expect(hero.map((h) => h.image.id)).toEqual(SAMPLE_HERO);
		expect(hero[0].project.slug).toBe("the-gathering");
	});

	it("hero: skips chosen photos in unpublished projects", async () => {
		db.sqlite.exec("UPDATE projects SET status = 'draft' WHERE slug = 'the-gathering'");
		expect((await queryHome(db)).hero.map((h) => h.image.id)).toEqual(SAMPLE_HERO.slice(1));
	});

	it("hero, automatic (nothing chosen): leading featured projects, first portrait, third in the middle", async () => {
		db.sqlite.exec("DELETE FROM settings WHERE key = 'hero'");
		const { slides, hero } = await queryHome(db);
		const [a, b, c] = slides.slice(0, 3).map((s) => s.slug);
		expect(hero.map((h) => h.project.slug)).toEqual([a, c, b]);
		for (const h of hero) {
			const p = published.find((x) => x.slug === h.project.slug)!;
			const portrait = p.media.find((m) => m.kind === "image" && m.width / m.height <= 0.9);
			expect(h.image.id).toBe(portrait?.id ?? p.coverMediaId);
		}
	});
});

describe("search index", () => {
	it("has slug, title, category name and description", async () => {
		const idx = await querySearchIndex(db);
		expect(idx[0]).toEqual({
			slug: published[0].slug,
			title: published[0].title,
			category: published[0].category!.name,
			description: published[0].description,
		});
	});
});

describe("schema", () => {
	it("rejects bad values", () => {
		expect(() => db.sqlite.exec("UPDATE media SET layout = 'wide' WHERE id = 'sample-city-in-may-m1'")).toThrow();
		expect(() => db.sqlite.exec("UPDATE projects SET featured = 2 WHERE slug = 'city-in-may'")).toThrow();
		expect(() => db.sqlite.exec("UPDATE projects SET status = 'live' WHERE slug = 'city-in-may'")).toThrow();
		expect(() => db.sqlite.exec("UPDATE projects SET category_id = 'cat-none' WHERE slug = 'city-in-may'")).toThrow();
	});

	it("deletes a project's media with it", () => {
		db.sqlite.exec("DELETE FROM projects WHERE slug = 'city-in-may'");
		const row = db.sqlite.prepare("SELECT count(*) AS n FROM media WHERE project_id = 'sample-city-in-may'").get() as { n: number };
		expect(row.n).toBe(0);
	});
});
