import { describe, expect, it } from "vitest";
import { isRevalidatablePath, menuMayChange, pathsForProject } from "./revalidate";

describe("pathsForProject", () => {
	it("covers the project, the lists, its category, search and the related rows that show it", () => {
		expect(pathsForProject({ slug: "a", category: { slug: "editorial" } }, [{ slug: "b" }, { slug: "a" }])).toEqual([
			"/work/a",
			"/work",
			"/",
			"/portfolios",
			"/services",
			"/search-index.json",
			"/about",
			"/reviews",
			"/review",
			"/portfolios/editorial",
			"/work/b",
		]);
		expect(pathsForProject({ slug: "a", category: null })).not.toContain("/portfolios/");
	});
});

describe("menuMayChange", () => {
	const pub = (slug: string | null) => ({ published: true, category: slug ? { slug } : null });
	const draft = (slug: string | null) => ({ published: false, category: slug ? { slug } : null });
	it("is true when the published category set can change", () => {
		expect(menuMayChange(draft("a"), pub("a"))).toBe(true); // publish
		expect(menuMayChange(pub("a"), draft("a"))).toBe(true); // unpublish
		expect(menuMayChange(pub("a"), null)).toBe(true); // delete
		expect(menuMayChange(pub("a"), pub("b"))).toBe(true); // move
		expect(menuMayChange(pub(null), pub("a"))).toBe(true);
	});
	it("is false for edits that keep the category, and for drafts", () => {
		expect(menuMayChange(pub("a"), pub("a"))).toBe(false);
		expect(menuMayChange(pub(null), pub(null))).toBe(false);
		expect(menuMayChange(draft("a"), draft("b"))).toBe(false);
		expect(menuMayChange(null, draft("a"))).toBe(false); // create
		expect(menuMayChange(draft(null), pub(null))).toBe(false);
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
