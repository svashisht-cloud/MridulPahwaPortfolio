import { beforeEach, describe, expect, it } from "vitest";
import { pathsForProject } from "../revalidate";
import {
	ConflictError,
	ValidationError,
	adminAddImage,
	adminCreateCategory,
	adminCreateProject,
	adminDeleteMedia,
	adminDeleteProject,
	adminGetHero,
	adminGetHeroPhotos,
	adminGetProject,
	adminListProjects,
	adminSetHero,
	adminPublishState,
	adminReorderMedia,
	adminReorderProjects,
	adminUpdateMedia,
	adminUpdateProject,
} from "./admin";
import { SAMPLE_HERO } from "../sample-data";
import { queryHome, queryHomeSlides, queryProject, queryProjectCards } from "./queries";
import { createTestDb, type TestDb } from "./sqlite-test-db";

const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e";

let db: TestDb;
beforeEach(() => {
	db = createTestDb();
});

const image = (projectId: string, id = UUID) => ({
	id,
	r2Key: `photos/${projectId}/${id}.webp`,
	width: 3000,
	height: 2000,
	blurData: null,
	alt: "A test photo",
});

describe("listing and reading", () => {
	it("lists drafts too, in site order, with covers", async () => {
		const list = await adminListProjects(db);
		expect(list).toHaveLength(7);
		expect(list.some((p) => p.status === "draft")).toBe(true);
		expect(list.filter((p) => p.cover).length).toBe(7);
		expect(db.trips).toBe(1);
	});

	it("reads a draft with its media", async () => {
		const p = await adminGetProject(db, "sample-archive-draft");
		expect(p?.status).toBe("draft");
		expect(p?.media.length).toBeGreaterThan(0);
		expect(await adminGetProject(db, "nope")).toBeNull();
	});
});

describe("creating and editing a project", () => {
	it("creates a draft at the top with a unique slug", async () => {
		const slug = await adminCreateProject(db, { id: "n1", title: "Late Summer Light" });
		expect(slug).toBe("late-summer-light-2");
		const list = await adminListProjects(db);
		expect(list[0]).toMatchObject({ id: "n1", status: "draft", featured: false });
		// Drafts never show publicly.
		expect((await queryProjectCards(db)).some((c) => c.id === "n1")).toBe(false);
	});

	it("publishes once it has a photo, and appears everywhere", async () => {
		await adminCreateProject(db, { id: "n1", title: "New Work" });
		await adminAddImage(db, "n1", image("n1"));
		await adminUpdateProject(db, "n1", { status: "published", featured: true, categoryId: "cat-editorial", credits: [{ label: "A", url: "https://a.test" }] });
		const res = await queryProject(db, "new-work");
		expect(res?.project).toMatchObject({ status: "published", featured: true, category: { slug: "editorial" }, credits: [{ label: "A", url: "https://a.test" }] });
		const slides = await queryHomeSlides(db);
		expect(slides.at(-1)?.id).toBe("n1"); // joins the end of the home slides
	});

	it("unfeaturing clears the home order", async () => {
		await adminUpdateProject(db, "sample-late-summer-light", { featured: false });
		expect((await queryHomeSlides(db)).some((s) => s.id === "sample-late-summer-light")).toBe(false);
	});

	it("refuses a taken slug, an unknown category and another project's photo as cover", async () => {
		await expect(adminUpdateProject(db, "sample-city-in-may", { slug: "late-summer-light" })).rejects.toBeInstanceOf(ConflictError);
		await expect(adminUpdateProject(db, "sample-city-in-may", { categoryId: "cat-nope" })).rejects.toBeInstanceOf(ValidationError);
		const other = (await adminGetProject(db, "sample-late-summer-light"))!.media[0].id;
		await expect(adminUpdateProject(db, "sample-city-in-may", { coverMediaId: other })).rejects.toBeInstanceOf(ValidationError);
		expect(await adminUpdateProject(db, "nope", { title: "x" })).toBe(false);
	});

	it("reorders projects", async () => {
		const ids = (await adminListProjects(db)).map((p) => p.id).reverse();
		await adminReorderProjects(db, ids);
		expect((await adminListProjects(db)).map((p) => p.id)).toEqual(ids);
	});
});

describe("media", () => {
	it("appends uploads, edits, reorders and deletes", async () => {
		const added = await adminAddImage(db, "sample-city-in-may", image("sample-city-in-may"));
		let p = (await adminGetProject(db, "sample-city-in-may"))!;
		expect(p.media.at(-1)?.id).toBe(added.id);

		expect(await adminUpdateMedia(db, added.id, { layout: "full", alt: null })).toMatchObject({ layout: "full", alt: null });

		const ids = p.media.map((m) => m.id).reverse();
		await adminReorderMedia(db, "sample-city-in-may", ids);
		p = (await adminGetProject(db, "sample-city-in-may"))!;
		expect(p.media.map((m) => m.id)).toEqual(ids);

		await adminUpdateProject(db, "sample-city-in-may", { coverMediaId: added.id });
		expect(await adminDeleteMedia(db, added.id)).toEqual({ projectId: "sample-city-in-may", r2Key: added.r2Key });
		p = (await adminGetProject(db, "sample-city-in-may"))!;
		expect(p.coverMediaId).toBeNull();
		expect(await adminDeleteMedia(db, added.id)).toBeNull();
	});

	it("deleting a project returns its photo keys and clears category covers", async () => {
		const before = (await adminGetProject(db, "sample-late-summer-light"))!;
		const keys = await adminDeleteProject(db, "sample-late-summer-light");
		expect(keys?.sort()).toEqual(before.media.flatMap((m) => (m.kind === "image" ? [m.r2Key] : [])).sort());
		expect(await adminGetProject(db, "sample-late-summer-light")).toBeNull();
		const { results } = await db.prepare("SELECT COUNT(*) AS n FROM media WHERE project_id = 'sample-late-summer-light'").all<{ n: number }>();
		expect(results[0].n).toBe(0);
		expect(await adminDeleteProject(db, "sample-late-summer-light")).toBeNull();
	});
});

describe("categories", () => {
	it("creates with a unique slug at the end", async () => {
		const a = await adminCreateCategory(db, { id: "c1", name: "Editorial" });
		expect(a.slug).toBe("editorial-2");
	});
});

describe("adminPublishState", () => {
	it("lists the projects whose related row shows this one", async () => {
		const state = await adminPublishState(db, "sample-city-in-may");
		expect(state?.published).toBe(true);
		const paths = pathsForProject(state!, state!.relatedTo);
		expect(paths).toContain("/work/city-in-may");
		expect(state!.relatedTo.length).toBe(3);
		for (const r of state!.relatedTo) {
			const page = await queryProject(db, r.slug);
			expect(page?.related.map((x) => x.slug)).toContain("city-in-may");
		}
	});

	it("is unpublished for drafts and null for unknown ids", async () => {
		expect((await adminPublishState(db, "sample-archive-draft"))?.published).toBe(false);
		expect(await adminPublishState(db, "nope")).toBeNull();
	});
});

describe("hero photos", () => {
	it("reads, replaces and clears the hero, which the home page then uses", async () => {
		expect(await adminGetHero(db)).toEqual(SAMPLE_HERO);
		const next = [SAMPLE_HERO[2], SAMPLE_HERO[0]];
		await adminSetHero(db, next);
		expect(await adminGetHero(db)).toEqual(next);
		expect((await queryHome(db)).hero.map((h) => h.image.id)).toEqual(next);
		await adminSetHero(db, []);
		expect(await adminGetHero(db)).toEqual([]);
		expect((await queryHome(db)).hero).toHaveLength(3); // automatic again
	});

	it("rejects unknown photos, videos and more than three", async () => {
		await expect(adminSetHero(db, ["nope"])).rejects.toBeInstanceOf(ValidationError);
		await expect(adminSetHero(db, ["sample-late-summer-light-yt"])).rejects.toBeInstanceOf(ValidationError);
		await expect(adminSetHero(db, [...SAMPLE_HERO, "sample-city-in-may-m1"])).rejects.toBeInstanceOf(ValidationError);
	});

	it("returns the hero photos in order, with their project", async () => {
		const photos = await adminGetHeroPhotos(db);
		expect(photos.map((p) => p.media.id)).toEqual(SAMPLE_HERO);
		expect(photos.every((p) => p.projectTitle && p.published && p.media.r2Key)).toBe(true);
	});

	it("drops a deleted photo from the list", async () => {
		await adminDeleteMedia(db, SAMPLE_HERO[1]);
		expect(await adminGetHero(db)).toEqual([SAMPLE_HERO[0], SAMPLE_HERO[2]]);
	});
});
