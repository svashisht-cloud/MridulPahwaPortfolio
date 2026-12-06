import { describe, expect, it } from "vitest";
import { isRevalidatablePath, pathsForProject } from "./revalidate";

describe("pathsForProject", () => {
	it("covers the project, the lists, its category, search and the related rows that show it", () => {
		expect(pathsForProject({ slug: "a", category: { slug: "editorial" } }, [{ slug: "b" }, { slug: "a" }])).toEqual([
			"/work/a",
			"/work",
			"/",
			"/portfolios",
			"/search-index.json",
			"/portfolios/editorial",
			"/work/b",
		]);
		expect(pathsForProject({ slug: "a", category: null })).not.toContain("/portfolios/");
	});
});

describe("isRevalidatablePath", () => {
	it("accepts site paths only", () => {
		for (const ok of ["/", "/work/a", "/search-index.json"]) expect(isRevalidatablePath(ok)).toBe(true);
		for (const bad of ["", "work", "//evil.com", "/a?b=1", "/a#x", "/a b", 3, null, "/" + "x".repeat(1024)]) {
			expect(isRevalidatablePath(bad)).toBe(false);
		}
	});
});
