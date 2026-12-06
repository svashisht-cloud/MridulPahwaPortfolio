import { describe, expect, it } from "vitest";
import type { SearchEntry } from "./projects";
import { searchProjects } from "./search";

const INDEX: SearchEntry[] = [
	{ slug: "a", title: "Monsoon Portraits", category: "Portrait", description: "Rainy week" },
	{ slug: "b", title: "City in May", category: "Commercial", description: "Street and portrait studies" },
	{ slug: "c", title: "Café Nights", category: "Editorial", description: null },
];

describe("searchProjects", () => {
	it("returns nothing for an empty query", () => {
		expect(searchProjects(INDEX, "   ")).toEqual([]);
	});
	it("matches title, category and description, title first", () => {
		expect(searchProjects(INDEX, "portrait").map((r) => r.slug)).toEqual(["a", "b"]);
	});
	it("requires every term", () => {
		expect(searchProjects(INDEX, "city street").map((r) => r.slug)).toEqual(["b"]);
		expect(searchProjects(INDEX, "city rainy")).toEqual([]);
	});
	it("ignores case and accents", () => {
		expect(searchProjects(INDEX, "CAFE").map((r) => r.slug)).toEqual(["c"]);
	});
});
