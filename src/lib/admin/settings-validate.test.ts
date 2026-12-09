import { describe, expect, it } from "vitest";
import { parseSettingsPatch } from "./validate";

describe("parseSettingsPatch", () => {
	it("returns only the fields given, cleaned", () => {
		const { data, errors } = parseSettingsPatch({
			whatsapp: { number: "+91 98765-43210", message: " Hi " },
			calendlyUrl: "https://calendly.com/mridul/intro",
			contactEmail: " hello@mridul.in ",
		});
		expect(errors).toEqual({});
		expect(data).toEqual({
			whatsapp: { number: "919876543210", message: "Hi" },
			calendlyUrl: "https://calendly.com/mridul/intro",
			contactEmail: "hello@mridul.in",
		});
	});

	it("accepts a known cursor style and rejects others", () => {
		expect(parseSettingsPatch({ cursor: "blob" })).toEqual({ data: { cursor: "blob" }, errors: {} });
		expect(parseSettingsPatch({ cursor: "laser" }).errors.cursor).toBeTruthy();
	});

	it("accepts a hero headline size and rejects others", () => {
		expect(parseSettingsPatch({ heroText: "large" })).toEqual({ data: { heroText: "large" }, errors: {} });
		expect(parseSettingsPatch({ heroText: "huge" }).errors.heroText).toBeTruthy();
	});

	it("allows empty contact values (they hide the item on the site)", () => {
		const { data, errors } = parseSettingsPatch({ whatsapp: { number: "", message: "" }, calendlyUrl: "", contactEmail: "" });
		expect(errors).toEqual({});
		expect(data.calendlyUrl).toBe("");
	});

	it("rejects bad contact values", () => {
		const { errors } = parseSettingsPatch({
			whatsapp: { number: "12ab" },
			calendlyUrl: "https://evil.example/calendly.com",
			contactEmail: "not-an-email",
		});
		expect(Object.keys(errors).sort()).toEqual(["calendlyUrl", "contactEmail", "whatsapp.number"]);
		expect(parseSettingsPatch({ calendlyUrl: "http://calendly.com/x" }).errors.calendlyUrl).toBeDefined();
		expect(parseSettingsPatch({ calendlyUrl: "https://eu.calendly.com/x" }).errors).toEqual({});
	});

	it("checks social links", () => {
		const { data, errors } = parseSettingsPatch({
			socials: [
				{ label: "Instagram", url: "https://instagram.com/mridul" },
				{ label: "", url: "javascript:alert(1)" },
			],
		});
		expect(data.socials?.[0]).toEqual({ label: "Instagram", url: "https://instagram.com/mridul" });
		expect(Object.keys(errors).sort()).toEqual(["socials.1.label", "socials.1.url"]);
		expect(parseSettingsPatch({ socials: Array.from({ length: 11 }, () => ({ label: "X", url: "https://x.com" })) }).errors.socials).toBeDefined();
	});

	it("cleans services and gives each a unique id", () => {
		const { data, errors } = parseSettingsPatch({
			services: [
				{ id: "weddings", name: "Weddings", includes: "One\n\n Two \nThree", categorySlug: "wedding", mediaId: "abc-1", price: "", hidden: false },
				{ name: "Weddings", includes: [], categorySlug: "Not A Slug", mediaId: "bad id!" },
				{ id: "weddings", name: "Films", mediaId: "abc-2" },
				{ name: "", mediaId: "abc-3" },
			],
		});
		expect(errors).toEqual({ "services.1.mediaId": "Choose a photo for this service.", "services.3.name": "Give the service a name." });
		const s = data.services!;
		expect(s.map((x) => x.id)).toEqual(["weddings", "weddings-2", "films", "service-4"]);
		expect(s[0]).toMatchObject({ includes: ["One", "Two", "Three"], categorySlug: "wedding", mediaId: "abc-1", price: null });
		expect(s[1]).toMatchObject({ categorySlug: null, mediaId: null });
	});

	it("cleans the about content", () => {
		const { data, errors } = parseSettingsPatch({
			about: {
				heading: "Hi *there*",
				body: ["One", "", "Two"],
				facts: [{ value: "8+", label: "Years" }, { value: "", label: "Empty" }],
				steps: [{ title: "Hello", text: "Say hi" }],
			},
		});
		expect(errors).toEqual({});
		expect(data.about).toEqual({
			heading: "Hi *there*",
			body: ["One", "Two"],
			facts: [{ value: "8+", label: "Years" }],
			steps: [{ title: "Hello", text: "Say hi" }],
		});
		expect(parseSettingsPatch({ about: { heading: "" } }).errors["about.heading"]).toBeDefined();
	});

	it("rejects a non-object body", () => {
		expect(parseSettingsPatch("x").errors.form).toBeDefined();
	});
});

describe("parseSettingsPatch: trusted and Google link", () => {
	const KEY = "photos/site/0b4c2f9e-8f1a-4d2b-9c3e-1a2b3c4d5e6f.webp";
	it("cleans items and keeps good logos", () => {
		const { data, errors } = parseSettingsPatch({
			trusted: {
				heading: "",
				items: [
					{ id: "a", name: " The Grand ", url: "https://grand.example", logo: { r2Key: KEY, width: 600.4, height: 200 } },
					{ id: "a", name: "Vogue", url: "", logo: null },
				],
			},
		});
		expect(errors).toEqual({});
		expect(data.trusted).toEqual({
			heading: "Trusted by",
			items: [
				{ id: "a", name: "The Grand", url: "https://grand.example", logo: { r2Key: KEY, width: 600, height: 200 } },
				{ id: "t-2", name: "Vogue", url: null, logo: null },
			],
		});
	});
	it("refuses a malformed list or logo instead of treating it as empty (an empty list deletes the logos)", () => {
		expect(parseSettingsPatch({ trusted: "oops" }).errors.trusted).toBeTruthy();
		expect(parseSettingsPatch({ trusted: { heading: "x" } }).errors.trusted).toBeTruthy();
		expect(parseSettingsPatch({ trusted: { heading: "x" } }).data.trusted).toBeUndefined();
		expect(parseSettingsPatch({ trusted: { items: [] } }).data.trusted?.items).toEqual([]);
		const bad = parseSettingsPatch({ trusted: { items: [{ name: "Vogue", logo: { r2Key: "photos/p1/x.webp", width: 1, height: 1 } }] } });
		expect(bad.errors["trusted.0.logo"]).toBeTruthy();
	});
	it("needs names and https links, at most 16", () => {
		const { errors } = parseSettingsPatch({ trusted: { items: [{ name: "", url: "http://x.com" }] } });
		expect(errors["trusted.0.name"]).toBeTruthy();
		expect(errors["trusted.0.url"]).toBeTruthy();
		expect(parseSettingsPatch({ trusted: { items: Array.from({ length: 17 }, () => ({ name: "x" })) } }).errors.trusted).toBeTruthy();
	});
	it("checks the Google review link", () => {
		expect(parseSettingsPatch({ googleReviewUrl: "https://g.page/r/abc/review" }).data.googleReviewUrl).toBe("https://g.page/r/abc/review");
		expect(parseSettingsPatch({ googleReviewUrl: "" }).data.googleReviewUrl).toBe("");
		expect(parseSettingsPatch({ googleReviewUrl: "g.page" }).errors.googleReviewUrl).toBeTruthy();
	});
	it("checks the header, hero headline and band words", () => {
		expect(parseSettingsPatch({ siteName: "  Studio ", tagline: " Films " }).data).toEqual({ siteName: "Studio", tagline: "Films" });
		expect(parseSettingsPatch({ siteName: " " }).errors.siteName).toBeTruthy();
		expect(parseSettingsPatch({ heroHeadline: ["A", " ", "B"] }).errors.heroHeadline).toBeTruthy();
		expect(parseSettingsPatch({ heroHeadline: [" "] }).errors.heroHeadline).toBeTruthy();
		expect(parseSettingsPatch({ heroHeadline: ["A", ""] }).data.heroHeadline).toEqual(["A"]);
		expect(parseSettingsPatch({ strip: null }).data).toEqual({ strip: null });
		const strip = parseSettingsPatch({ strip: [{ text: "Weddings", serviceId: "weddings" }, { text: "Films", serviceId: "NOPE" }, { text: "" }] });
		expect(strip.data.strip).toEqual([
			{ text: "Weddings", serviceId: "weddings" },
			{ text: "Films", serviceId: null },
			{ text: "", serviceId: null },
		]);
		expect(strip.errors["strip.2.text"]).toBeTruthy();
		expect(parseSettingsPatch({ strip: "x" }).errors.strip).toBeTruthy();
	});
	it("checks the home video", () => {
		const v = {
			video: { r2Key: "photos/site/9b2c1e7a-4f3d-4a8e-9c1b-2d3e4f5a6b7c.mp4", width: 1920, height: 1080, duration: 18.44 },
			poster: { r2Key: "photos/site/3a1f0c9e-8d7b-4c6a-b5e4-f3d2c1b0a998.webp", width: 1920, height: 1080 },
			caption: "  Showreel  ",
			sound: true,
		};
		expect(parseSettingsPatch({ homeVideo: v }).data.homeVideo).toEqual({
			...v,
			video: { ...v.video, duration: 18.4 },
			caption: "Showreel",
			heading: "",
			text: "",
			enabled: true,
		});
		expect(parseSettingsPatch({ homeVideo: { ...v, heading: " Train with a *beat* ", text: "x".repeat(300) } }).data.homeVideo).toMatchObject({
			heading: "Train with a *beat*",
			text: "x".repeat(200),
		});
		expect(parseSettingsPatch({ homeVideo: null }).data).toEqual({ homeVideo: null });
		expect(parseSettingsPatch({ homeVideo: { ...v, video: { ...v.video, duration: 45 } } }).errors.homeVideo).toMatch(/10 to 30/);
		expect(parseSettingsPatch({ homeVideo: { ...v, video: { ...v.video, r2Key: "photos/p1/x.mp4" } } }).errors.homeVideo).toBeTruthy();
		// Malformed is an error, never "none".
		expect(parseSettingsPatch({ homeVideo: "x" })).toMatchObject({ data: {}, errors: { homeVideo: expect.any(String) } });
	});
});
