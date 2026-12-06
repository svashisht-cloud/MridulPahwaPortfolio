import { describe, expect, it } from "vitest";
import { parseCategoryName, parseIdList, parseMediaPatch, parseNewImage, parseProjectPatch, slugify } from "./validate";

const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("slugify", () => {
	it("makes URL-safe slugs", () => {
		expect(slugify("Late Summer Light!")).toBe("late-summer-light");
		expect(slugify("  Café — Délhi  ")).toBe("cafe-delhi");
		expect(slugify("!!!")).toBe("");
		expect(slugify("a".repeat(100)).length).toBe(80);
	});
});

describe("parseProjectPatch", () => {
	it("keeps only the fields sent, trimmed, empty text as null", () => {
		const { data, errors } = parseProjectPatch({ title: "  Hi  ", description: "  ", client: "Vogue", extra: 1 });
		expect(errors).toEqual({});
		expect(data).toEqual({ title: "Hi", description: null, client: "Vogue" });
	});

	it("reports bad fields by name", () => {
		const { errors } = parseProjectPatch({
			title: "",
			slug: "Bad Slug",
			status: "live",
			featured: "yes",
			shootDate: "06/12/2026",
			categoryId: "x y",
		});
		expect(Object.keys(errors).sort()).toEqual(["categoryId", "featured", "shootDate", "slug", "status", "title"]);
	});

	it("validates credits row by row and drops empty rows", () => {
		const { data, errors } = parseProjectPatch({
			credits: [
				{ label: "Styling", url: "https://example.com" },
				{ label: "", url: "" },
				{ label: "Hair", url: "javascript:alert(1)" },
			],
		});
		expect(data.credits).toEqual([{ label: "Styling", url: "https://example.com" }]);
		expect(errors).toEqual({ "credits.2.url": "Use a full link starting with https://" });
	});

	it("accepts null to clear category, cover and date", () => {
		expect(parseProjectPatch({ categoryId: null, coverMediaId: "", shootDate: null }).data).toEqual({
			categoryId: null,
			coverMediaId: null,
			shootDate: null,
		});
	});

	it("rejects non-objects", () => {
		expect(parseProjectPatch("x").errors.form).toBeTruthy();
	});
});

describe("parseMediaPatch", () => {
	it("accepts alt and layout", () => {
		expect(parseMediaPatch({ alt: " A view ", layout: "full" })).toEqual({ data: { alt: "A view", layout: "full" }, errors: {} });
		expect(parseMediaPatch({ layout: "wide" }).errors.layout).toBeTruthy();
	});
});

describe("parseNewImage", () => {
	const good = { id: UUID, r2Key: `photos/p1/${UUID}.webp`, width: 6000, height: 4000, blurData: "data:image/jpeg;base64,AA", alt: "" };

	it("accepts a row whose key belongs to this project and id", () => {
		expect(parseNewImage(good, "p1").data).toEqual({ ...good, alt: null });
	});

	it("rejects keys of other projects or ids, bad sizes, and odd blur data", () => {
		expect(parseNewImage({ ...good }, "p2").error).toBe("Bad key.");
		expect(parseNewImage({ ...good, r2Key: `photos/p1/${UUID.replace("0f", "1f")}.webp` }, "p1").error).toBe("Bad key.");
		expect(parseNewImage({ ...good, width: 0 }, "p1").error).toBe("Bad size.");
		expect(parseNewImage({ ...good, height: 1.5 }, "p1").error).toBe("Bad size.");
		expect(parseNewImage({ ...good, blurData: "javascript:x" }, "p1").data?.blurData).toBeNull();
	});
});

describe("parseIdList and parseCategoryName", () => {
	it("needs distinct, safe ids", () => {
		expect(parseIdList({ ids: ["a", "b"] })).toEqual(["a", "b"]);
		expect(parseIdList({ ids: ["a", "a"] })).toBeNull();
		expect(parseIdList({ ids: ["a b"] })).toBeNull();
		expect(parseIdList({})).toBeNull();
	});

	it("needs a usable name", () => {
		expect(parseCategoryName({ name: " Fashion " })).toEqual({ name: "Fashion" });
		expect(parseCategoryName({ name: "!!" }).error).toBeTruthy();
		expect(parseCategoryName({}).error).toBeTruthy();
	});
});
