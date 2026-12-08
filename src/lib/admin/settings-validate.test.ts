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
				{ id: "weddings", name: "Films" },
				{ name: "" },
			],
		});
		expect(errors).toEqual({ "services.3.name": "Give the service a name." });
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
