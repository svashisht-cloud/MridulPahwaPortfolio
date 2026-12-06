import { describe, expect, it } from "vitest";
import { SAMPLE_CATEGORIES, SAMPLE_PROJECTS } from "./sample-data";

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

	it("gives every project a known category and a draft to test against", () => {
		const ids = new Set(SAMPLE_CATEGORIES.map((c) => c.id));
		expect(SAMPLE_PROJECTS.every((p) => p.categoryId && ids.has(p.categoryId))).toBe(true);
		expect(SAMPLE_PROJECTS.some((p) => p.status === "draft")).toBe(true);
	});

	it("keeps media sort order contiguous", () => {
		for (const p of SAMPLE_PROJECTS) {
			expect(p.media.map((m) => m.sortOrder)).toEqual(p.media.map((_, i) => i));
		}
	});
});
