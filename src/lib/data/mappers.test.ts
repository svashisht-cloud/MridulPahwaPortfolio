import { describe, expect, it } from "vitest";
import {
	parseAboutPhoto,
	DEFAULT_SETTINGS,
	parseLinks,
	parseSettings,
	rowToCategory,
	rowToMedia,
	rowToProject,
	rowToProjectCard,
	rowsToMedia,
	type MediaRow,
	type ProjectCardRow,
	type ProjectRow,
} from "./mappers";

const projectRow = (over: Partial<ProjectRow> = {}): ProjectRow => ({
	id: "p1",
	slug: "late-summer",
	title: "Late Summer",
	description: "Copy",
	category_id: "c1",
	cat_slug: "editorial",
	cat_name: "Editorial",
	client: "Sample Studio",
	credits: '[{"label":"Styling: Jane","url":"https://example.com"}]',
	cover_media_id: "m1",
	status: "published",
	sort_order: 2,
	featured: 1,
	home_order: 0,
	shoot_date: "2024-09-16",
	created_at: "2026-12-06T00:00:00Z",
	updated_at: "2026-12-06T00:00:00Z",
	...over,
});

const mediaRow = (over: Partial<MediaRow> = {}): MediaRow => ({
	id: "m1",
	project_id: "p1",
	kind: "image",
	r2_key: "photos/p1/a.jpg",
	youtube_id: null,
	width: 3000,
	height: 2000,
	blur_data: null,
	alt: "Alt",
	title: null,
	layout: "auto",
	sort_order: 0,
	created_at: "2026-12-06T00:00:00Z",
	...over,
});

describe("rowToProject", () => {
	it("maps columns to camelCase, joins the category, parses credits and booleans", () => {
		expect(rowToProject(projectRow())).toEqual({
			id: "p1",
			slug: "late-summer",
			title: "Late Summer",
			description: "Copy",
			categoryId: "c1",
			category: { id: "c1", slug: "editorial", name: "Editorial" },
			client: "Sample Studio",
			credits: [{ label: "Styling: Jane", url: "https://example.com" }],
			coverMediaId: "m1",
			status: "published",
			sortOrder: 2,
			featured: true,
			homeOrder: 0,
			shootDate: "2024-09-16",
			createdAt: "2026-12-06T00:00:00Z",
			updatedAt: "2026-12-06T00:00:00Z",
		});
	});

	it("has no category when the project has none", () => {
		const p = rowToProject(projectRow({ category_id: null, cat_slug: null, cat_name: null }));
		expect(p.category).toBeNull();
		expect(p.categoryId).toBeNull();
	});

	it("treats featured 0 as false and any unknown status as draft", () => {
		const p = rowToProject(projectRow({ featured: 0, home_order: null, status: "archived" }));
		expect(p.featured).toBe(false);
		expect(p.homeOrder).toBeNull();
		expect(p.status).toBe("draft");
	});

	it("survives bad credits JSON", () => {
		expect(rowToProject(projectRow({ credits: "not json" })).credits).toEqual([]);
		expect(rowToProject(projectRow({ credits: null })).credits).toEqual([]);
		expect(rowToProject(projectRow({ credits: '{"label":"x"}' })).credits).toEqual([]);
	});
});

describe("parseLinks", () => {
	it("drops entries missing a label or url, and trims", () => {
		expect(
			parseLinks('[{"label":" A ","url":" https://a "},{"label":"B"},{"url":"https://c"},3,null,{"label":"","url":"x"}]'),
		).toEqual([{ label: "A", url: "https://a" }]);
	});
});

describe("rowToMedia", () => {
	it("maps an image, defaulting layout to auto", () => {
		expect(rowToMedia(mediaRow({ layout: null }))).toEqual({
			id: "m1",
			projectId: "p1",
			kind: "image",
			r2Key: "photos/p1/a.jpg",
			width: 3000,
			height: 2000,
			blurData: null,
			alt: "Alt",
			layout: "auto",
			sortOrder: 0,
			createdAt: "2026-12-06T00:00:00Z",
		});
		expect(rowToMedia(mediaRow({ layout: "full" }))).toMatchObject({ layout: "full" });
		expect(rowToMedia(mediaRow({ layout: "weird" }))).toMatchObject({ layout: "auto" });
	});

	it("maps a YouTube item", () => {
		expect(
			rowToMedia(mediaRow({ kind: "youtube", r2_key: null, width: null, height: null, youtube_id: "aqz-KE-bpKQ", title: "BTS" })),
		).toEqual({
			id: "m1",
			projectId: "p1",
			kind: "youtube",
			youtubeId: "aqz-KE-bpKQ",
			title: "BTS",
			sortOrder: 0,
			createdAt: "2026-12-06T00:00:00Z",
		});
	});

	it("drops rows that can't render", () => {
		expect(rowToMedia(mediaRow({ r2_key: null }))).toBeNull();
		expect(rowToMedia(mediaRow({ width: 0 }))).toBeNull();
		expect(rowToMedia(mediaRow({ height: null }))).toBeNull();
		expect(rowToMedia(mediaRow({ kind: "youtube", youtube_id: null }))).toBeNull();
		expect(rowToMedia(mediaRow({ kind: "audio" }))).toBeNull();
		expect(rowsToMedia([mediaRow(), mediaRow({ id: "m2", r2_key: null })]).map((m) => m.id)).toEqual(["m1"]);
	});
});

describe("rowToCategory and rowToProjectCard", () => {
	it("maps a category", () => {
		expect(
			rowToCategory({
				id: "c1",
				slug: "editorial",
				name: "Editorial",
				description: null,
				cover_media_id: "m1",
				sort_order: 1,
				created_at: "t",
			}),
		).toEqual({ id: "c1", slug: "editorial", name: "Editorial", description: null, coverMediaId: "m1", sortOrder: 1, createdAt: "t" });
	});

	const cardRow: ProjectCardRow = {
		id: "p1",
		slug: "s",
		title: "T",
		client: "Acme",
		category_id: "c1",
		cat_slug: "editorial",
		cat_name: "Editorial",
		shoot_date: "2025-10-04",
		cv_id: "m1",
		cv_r2_key: "photos/p1/a.jpg",
		cv_width: 3000,
		cv_height: 2000,
		cv_blur_data: null,
		cv_alt: null,
		cv_layout: "auto",
		cv_sort_order: 4,
		cv_created_at: "t",
	};

	it("builds a card with its cover photo", () => {
		const card = rowToProjectCard(cardRow);
		expect(card.client).toBe("Acme");
		expect(rowToProjectCard({ ...cardRow, client: "" }).client).toBeNull();
		expect(card.category).toEqual({ id: "c1", slug: "editorial", name: "Editorial" });
		expect(card.cover).toMatchObject({ id: "m1", projectId: "p1", kind: "image", width: 3000, height: 2000, sortOrder: 4 });
		expect(card.year).toBe("2025");
		expect(card.peek).toEqual([]);
		expect(rowToProjectCard({ ...cardRow, shoot_date: null }).year).toBeNull();
		expect(rowToProjectCard({ ...cardRow, shoot_date: "soon" }).year).toBeNull();
	});

	it("has a null cover when the project has no photo", () => {
		expect(rowToProjectCard({ ...cardRow, cv_id: null, cv_r2_key: null, cv_width: null, cv_height: null }).cover).toBeNull();
	});
});

describe("parseSettings", () => {
	it("parses every key", () => {
		const s = parseSettings([
			{ key: "whatsapp", value: '{"number":"+91 00000-00000","message":"Hi"}' },
			{ key: "calendly_url", value: '"https://calendly.com/x"' },
			{ key: "contact_email", value: '"a@b.c"' },
			{ key: "socials", value: '[{"label":"Instagram","url":"https://instagram.com/x"}]' },
			{
				key: "about",
				value: '{"heading":"Hello","body":["One","","Two"],"facts":[{"value":"8+","label":"Years"},{"value":"","label":"x"}],"steps":[{"title":"Hi","text":"Say hello"}]}',
			},
			{
				key: "services",
				value: JSON.stringify([
					{ id: "weddings", name: "Weddings", summary: "S", includes: ["A", " ", 3], categorySlug: "wedding", mediaId: "m1", price: "From 1", hidden: true },
					{ id: "weddings", name: "Duplicate id" },
					{ id: "Bad Id", name: "Bad" },
					{ id: "films", name: "Films" },
				]),
			},
			{ key: "cursor", value: '"ring"' },
			{ key: "hero_text", value: '"small"' },
		]);
		expect(s).toEqual({
			whatsapp: { number: "910000000000", message: "Hi" },
			calendlyUrl: "https://calendly.com/x",
			contactEmail: "a@b.c",
			socials: [{ label: "Instagram", url: "https://instagram.com/x" }],
			about: { heading: "Hello", body: ["One", "Two"], facts: [{ value: "8+", label: "Years" }], steps: [{ title: "Hi", text: "Say hello" }] },
			services: [
				{ id: "weddings", name: "Weddings", summary: "S", includes: ["A"], categorySlug: "wedding", mediaId: "m1", price: "From 1", hidden: true },
				{ id: "films", name: "Films", summary: "", includes: [], categorySlug: null, mediaId: null, price: null, hidden: false },
			],
			cursor: "ring",
			heroText: "small",
			trusted: { heading: "Trusted by", items: [] },
			googleReviewUrl: "",
			aboutPhoto: null,
			siteName: "Mridul Pahwa",
			tagline: "Event & Wedding Photographer",
			heroHeadline: ["Timeless visuals for", "extraordinary moments."],
			strip: null,
			homeVideo: null,
		});
		expect(parseSettings([{ key: "cursor", value: '"laser"' }]).cursor).toBe("viewfinder");
		expect(parseSettings([{ key: "hero_text", value: '"huge"' }]).heroText).toBe("medium");
	});

	it("reads the header, hero headline and band words", () => {
		const s = parseSettings([
			{ key: "site_name", value: '"  Studio M "' },
			{ key: "site_tagline", value: '""' },
			{ key: "hero_headline", value: '["One", " ", "Two", "Three"]' },
			{ key: "services_strip", value: '[{"text":"Weddings","serviceId":"weddings"},{"text":" "},{"text":"Films","serviceId":"Bad Id"},"x"]' },
		]);
		expect(s.siteName).toBe("Studio M");
		expect(s.tagline).toBe("");
		expect(s.heroHeadline).toEqual(["One", "Two"]);
		expect(s.strip).toEqual([
			{ text: "Weddings", serviceId: "weddings" },
			{ text: "Films", serviceId: null },
		]);
		// Empty or malformed: the defaults (and an empty band list stays empty: the band is hidden).
		const d = parseSettings([
			{ key: "site_name", value: '" "' },
			{ key: "hero_headline", value: '[]' },
			{ key: "services_strip", value: '[]' },
		]);
		expect(d.siteName).toBe(DEFAULT_SETTINGS.siteName);
		expect(d.heroHeadline).toEqual(DEFAULT_SETTINGS.heroHeadline);
		expect(d.strip).toEqual([]);
		expect(parseSettings([{ key: "services_strip", value: "null" }]).strip).toBeNull();
	});

	it("falls back to defaults for missing, malformed or wrongly typed values", () => {
		expect(parseSettings([])).toEqual(DEFAULT_SETTINGS);
		expect(
			parseSettings([
				{ key: "whatsapp", value: "{oops" },
				{ key: "calendly_url", value: "42" },
				{ key: "socials", value: '{"label":"x"}' },
				{ key: "about", value: '"just a string"' },
				{ key: "unknown", value: '"ignored"' },
			]),
		).toEqual(DEFAULT_SETTINGS);
	});

	it("splits an about body given as one string into paragraphs", () => {
		expect(parseSettings([{ key: "about", value: JSON.stringify({ body: "One\n\nTwo" }) }]).about).toEqual({
			heading: "About",
			body: ["One", "Two"],
			facts: [],
			steps: [],
		});
	});

	it("uses the default services until a list is saved, and keeps an empty saved list empty", () => {
		expect(parseSettings([]).services.length).toBeGreaterThan(0);
		expect(parseSettings([{ key: "services", value: "[]" }]).services).toEqual([]);
	});

	it("does not share default objects between calls", () => {
		const a = parseSettings([]);
		a.socials.push({ label: "x", url: "y" });
		expect(parseSettings([]).socials).toEqual([]);
	});
});

describe("parseAboutPhoto", () => {
	it("keeps a valid photo and clamps the focus point", () => {
		expect(parseAboutPhoto({ r2Key: "photos/site/a.webp", width: 1200, height: 1500, focusX: 130, focusY: -4 })).toEqual({
			r2Key: "photos/site/a.webp",
			width: 1200,
			height: 1500,
			focusX: 100,
			focusY: 0,
		});
		expect(parseAboutPhoto({ r2Key: "photos/p1/b.jpg", width: 10, height: 10 })).toMatchObject({ focusX: 50, focusY: 40 });
	});
	it("rejects bad keys and sizes", () => {
		expect(parseAboutPhoto({ r2Key: "secrets/x.jpg", width: 1, height: 1 })).toBeNull();
		expect(parseAboutPhoto({ r2Key: "photos/../x.jpg", width: 1, height: 1 })).toBeNull();
		expect(parseAboutPhoto({ r2Key: "photos/site/a.webp", width: 0, height: 1 })).toBeNull();
		expect(parseAboutPhoto(null)).toBeNull();
	});
});
