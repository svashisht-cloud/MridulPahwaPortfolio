import { describe, expect, it } from "vitest";
import { IMAGE_SIZES, IMAGE_WIDTHS, buildSrcSet, imageUrl, type ImageWidth } from "./images";

const KEY = "photos/p1/m1.jpg";
const BASE = "https://media.example.com";

describe("imageUrl", () => {
	it("points at the stored copy on the media domain when a base is set", () => {
		expect(imageUrl(KEY, 1200, BASE)).toBe("https://media.example.com/1200/photos/p1/m1.jpg");
		expect(imageUrl(KEY, 2560, BASE)).toBe("https://media.example.com/2560/photos/p1/m1.jpg");
	});

	it("tolerates a trailing slash on the base and a leading slash on the key", () => {
		expect(imageUrl("/" + KEY, 1200, BASE + "/")).toBe(imageUrl(KEY, 1200, BASE));
	});

	it("goes through the Worker's /media route when no base is set", () => {
		expect(imageUrl(KEY, 1200, "")).toBe("/media/1200/photos/p1/m1.jpg");
		expect(imageUrl(KEY, 2560, "")).toBe("/media/2560/photos/p1/m1.jpg");
	});

	it("rejects any width other than 1200 and 2560", () => {
		expect(() => imageUrl(KEY, 800 as ImageWidth, BASE)).toThrow();
	});
});

describe("buildSrcSet", () => {
	it("has exactly our two widths, in order", () => {
		expect(IMAGE_WIDTHS).toEqual([1200, 2560]);
		const entries = buildSrcSet(KEY, BASE).split(", ");
		expect(entries).toHaveLength(2);
		expect(entries[0]).toBe(`${imageUrl(KEY, 1200, BASE)} 1200w`);
		expect(entries[1]).toBe(`${imageUrl(KEY, 2560, BASE)} 2560w`);
	});

	it("works without a media base", () => {
		expect(buildSrcSet(KEY, "")).toBe("/media/1200/photos/p1/m1.jpg 1200w, /media/2560/photos/p1/m1.jpg 2560w");
	});
});

describe("IMAGE_SIZES", () => {
	it("matches the column layout", () => {
		expect(IMAGE_SIZES).toBe("(min-width: 1140px) 1110px, 100vw");
	});
});
