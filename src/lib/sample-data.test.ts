import { describe, expect, it } from "vitest";
import { getCategories, getCategory, getCover, getProjectBySlug, getPublishedProjects, getRelatedProjects, getSearchIndex } from "./projects";
import { SAMPLE_PROJECTS } from "./sample-data";

describe("sample data", () => {
	it("has unique slugs and ids", () => {
		const slugs = SAMPLE_PROJECTS.map((p) => p.slug);
		const ids = SAMPLE_PROJECTS.flatMap((p) => [p.id, ...p.media.map((m) => m.id)]);
		expect(new Set(slugs).size).toBe(slugs.length);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("gives every image a real width and height", () => {
		for (const p of SAMPLE_PROJECTS) {
			for (const m of p.media) {
				if (m.kind !== "image") continue;
				expect(m.width).toBeGreaterThan(0);
				expect(m.height).toBeGreaterThan(0);
			}
		}
	});

	it("keeps media sort order contiguous", () => {
		for (const p of SAMPLE_PROJECTS) {
			expect(p.media.map((m) => m.sortOrder)).toEqual(p.media.map((_, i) => i));
		}
	});
});

describe("projects", () => {
	it("never returns drafts", () => {
		const draft = SAMPLE_PROJECTS.find((p) => p.status === "draft");
		expect(draft).toBeDefined();
		expect(getPublishedProjects().some((p) => p.status !== "published")).toBe(false);
		expect(getProjectBySlug(draft!.slug)).toBeUndefined();
	});

	it("returns three other published projects as related", () => {
		for (const p of getPublishedProjects()) {
			const related = getRelatedProjects(p.slug);
			expect(related).toHaveLength(3);
			expect(related.some((r) => r.slug === p.slug)).toBe(false);
			expect(related.every((r) => r.status === "published")).toBe(true);
		}
	});
});

describe("covers, categories and search index", () => {
	it("gives every published project a cover, landscape when it has one", () => {
		for (const p of getPublishedProjects()) {
			const cover = getCover(p);
			expect(cover).toBeDefined();
			const hasLandscape = p.media.some((m) => m.kind === "image" && m.width > m.height);
			if (hasLandscape) expect(cover!.width).toBeGreaterThan(cover!.height);
		}
	});

	it("builds categories from published projects only", () => {
		const cats = getCategories();
		expect(cats.length).toBeGreaterThan(0);
		const total = cats.reduce((n, c) => n + c.projects.length, 0);
		expect(total).toBe(getPublishedProjects().filter((p) => p.category).length);
		expect(getCategory(cats[0].slug)?.label).toBe(cats[0].label);
		expect(getCategory("nope")).toBeUndefined();
	});

	it("indexes only published projects", () => {
		const slugs = getSearchIndex().map((e) => e.slug);
		expect(slugs).toEqual(getPublishedProjects().map((p) => p.slug));
	});
});
