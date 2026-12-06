import { describe, expect, it } from "vitest";
import { groupMediaRows, type MediaRow } from "./rows";
import type { ImageMedia, Media, YouTubeMedia } from "./types";

let n = 0;
const img = (width: number, height: number): ImageMedia => ({
	id: `m${++n}`,
	projectId: "p",
	kind: "image",
	r2Key: `photos/p/m${n}.jpg`,
	width,
	height,
	blurData: null,
	alt: null,
	layout: "auto",
	sortOrder: n,
	createdAt: "",
});
const L = () => img(3000, 2000); // 3:2 landscape
const P = () => img(2000, 3000); // 2:3 portrait
const yt = (): YouTubeMedia => ({ id: `y${++n}`, projectId: "p", kind: "youtube", youtubeId: "aqz-KE-bpKQ", title: null, sortOrder: n, createdAt: "" });

const ON = { enabled: true, portraitMaxRatio: 0.9, maxLookahead: 6 };
const shape = (rows: MediaRow[]) => rows.map((r) => (r.kind === "pair" ? "PP" : r.item.kind === "youtube" ? "Y" : r.item.width > r.item.height ? "L" : "P"));
const flat = (rows: MediaRow[]) => rows.flatMap((r) => (r.kind === "pair" ? r.items : [r.item])).map((m) => m.id);

describe("groupMediaRows", () => {
	it("pairs neighbouring portraits", () => {
		expect(shape(groupMediaRows([L(), P(), P(), L()], ON))).toEqual(["L", "PP", "L"]);
	});

	it("pulls the next portrait up past landscapes to fill a lone portrait's row", () => {
		const media: Media[] = [L(), P(), L(), L(), L(), P(), P()];
		const rows = groupMediaRows(media, ON);
		expect(shape(rows)).toEqual(["L", "PP", "L", "L", "L", "P"]);
		// The pulled photo is media[5]; it now sits right after media[1].
		expect(flat(rows)).toEqual([0, 1, 5, 2, 3, 4, 6].map((i) => media[i].id));
	});

	it("pulls past a video too, and keeps every item exactly once", () => {
		const media: Media[] = [P(), yt(), P(), L(), P()];
		const rows = groupMediaRows(media, ON);
		expect(shape(rows)).toEqual(["PP", "Y", "L", "P"]);
		expect([...flat(rows)].sort()).toEqual(media.map((m) => m.id).sort());
	});

	it("leaves a portrait single when no partner is within reach", () => {
		const far = [P(), ...Array.from({ length: 6 }, L), P()];
		expect(shape(groupMediaRows(far, ON))).toEqual(["P", "L", "L", "L", "L", "L", "L", "P"]);
		expect(shape(groupMediaRows([L(), P()], ON))).toEqual(["L", "P"]);
	});

	it("uses the threshold: 0.87 is portrait at 0.9, square never is", () => {
		expect(shape(groupMediaRows([img(870, 1000), P()], ON))).toEqual(["PP"]);
		expect(shape(groupMediaRows([img(870, 1000), P()], { ...ON, portraitMaxRatio: 0.85 }))).toEqual(["P", "P"]);
		expect(shape(groupMediaRows([P(), img(2000, 2000)], ON))).toEqual(["P", "P"]);
	});

	it("neighbours only when maxLookahead is 1", () => {
		expect(shape(groupMediaRows([P(), L(), P()], { ...ON, maxLookahead: 1 }))).toEqual(["P", "L", "P"]);
	});

	it("never pairs a photo set to full width, and pairs around it", () => {
		const full = { ...P(), layout: "full" as const };
		const media: Media[] = [P(), full, P()];
		const rows = groupMediaRows(media, ON);
		expect(shape(rows)).toEqual(["PP", "P"]);
		expect(flat(rows)).toEqual([media[0].id, media[2].id, full.id]);
		expect(shape(groupMediaRows([full, { ...P(), layout: "full" as const }], ON))).toEqual(["P", "P"]);
	});

	it("can be switched off", () => {
		expect(shape(groupMediaRows([P(), P()], { ...ON, enabled: false }))).toEqual(["P", "P"]);
	});
});
