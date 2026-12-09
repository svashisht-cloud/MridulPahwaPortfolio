import { describe, expect, it } from "vitest";
import { CONTACT_LIMITS, contactEmailText, contactLooksLikeBot, oneLine, parseContact } from "./contact";

const valid = { name: "Asha", email: "asha@example.com", phone: "", shootType: "Wedding", message: "We are getting married in March.", website: "", startedAt: null };

describe("parseContact", () => {
	it("accepts a valid enquiry and trims fields", () => {
		const { data, errors } = parseContact({ ...valid, name: "  Asha " });
		expect(errors).toEqual({});
		expect(data.name).toBe("Asha");
	});
	it("flags missing name, bad email and short message", () => {
		const { errors } = parseContact({ ...valid, name: "", email: "nope", message: "hi" });
		expect(Object.keys(errors).sort()).toEqual(["email", "message", "name"]);
	});
	it("rejects unknown shoot types and non-object input", () => {
		expect(parseContact({ ...valid, shootType: "Hack" }).errors.shootType).toBeDefined();
		expect(Object.keys(parseContact(null).errors).length).toBeGreaterThan(0);
	});
	it("surfaces the honeypot value", () => {
		expect(parseContact({ ...valid, website: "spam.biz" }).data.website).toBe("spam.biz");
	});
	it.each([[undefined, null], ["", null], ["abc", null], [-5, null], [1700000000000, 1700000000000], ["1700000000000", 1700000000000]])(
		"reads startedAt %j as %j",
		(raw, want) => expect(parseContact({ ...valid, startedAt: raw }).data.startedAt).toBe(want),
	);
});

describe("contactLooksLikeBot", () => {
	const now = 1_800_000_000_000;
	const data = (patch: Record<string, unknown>) => parseContact({ ...valid, ...patch }).data;
	it("flags a filled honeypot", () => expect(contactLooksLikeBot(data({ website: "x" }), now)).toBe(true));
	it("flags a form sent faster than a person could", () =>
		expect(contactLooksLikeBot(data({ startedAt: now - CONTACT_LIMITS.minFillMs + 1 }), now)).toBe(true));
	it("lets a normal send through, and one without a start time", () => {
		expect(contactLooksLikeBot(data({ startedAt: now - CONTACT_LIMITS.minFillMs }), now)).toBe(false);
		expect(contactLooksLikeBot(data({}), now)).toBe(false);
	});
});

describe("email helpers", () => {
	it("strips newlines so input can't inject headers", () => {
		expect(oneLine("Asha\r\nBcc: x@y.z")).toBe("Asha Bcc: x@y.z");
	});
	it("builds a plain-text body", () => {
		expect(contactEmailText({ ...valid })).toContain("Shoot type: Wedding");
	});
});
