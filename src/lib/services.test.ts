import { describe, expect, it } from "vitest";
import { stripLinks } from "./services";
import type { ServiceItem } from "./types";

const svc = (id: string, hidden = false): ServiceItem => ({
	id,
	name: id[0].toUpperCase() + id.slice(1),
	summary: "",
	includes: [],
	categorySlug: null,
	mediaId: null,
	price: null,
	hidden,
});

describe("stripLinks", () => {
	const services = [svc("weddings"), svc("films"), svc("portraits", true)];

	it("is one link per visible service when no words are set", () => {
		expect(stripLinks(null, services)).toEqual([
			{ label: "Weddings", href: "/services#weddings" },
			{ label: "Films", href: "/services#films" },
		]);
	});

	it("uses the chosen words, linking only to services that are shown", () => {
		expect(
			stripLinks(
				[
					{ text: "Big days", serviceId: "weddings" },
					{ text: "Faces", serviceId: "portraits" },
					{ text: "Stories", serviceId: null },
					{ text: "Gone", serviceId: "deleted" },
				],
				services,
			),
		).toEqual([
			{ label: "Big days", href: "/services#weddings" },
			{ label: "Faces", href: undefined },
			{ label: "Stories", href: undefined },
			{ label: "Gone", href: undefined },
		]);
		expect(stripLinks([], services)).toEqual([]);
	});
});
