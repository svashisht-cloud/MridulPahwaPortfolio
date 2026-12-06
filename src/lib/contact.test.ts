import { describe, expect, it } from "vitest";
import { contactEmailText, oneLine, parseContact } from "./contact";

const valid = { name: "Asha", email: "asha@example.com", phone: "", shootType: "Wedding", message: "We are getting married in March.", website: "" };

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
});

describe("email helpers", () => {
	it("strips newlines so input can't inject headers", () => {
		expect(oneLine("Asha\r\nBcc: x@y.z")).toBe("Asha Bcc: x@y.z");
	});
	it("builds a plain-text body", () => {
		expect(contactEmailText({ ...valid })).toContain("Shoot type: Wedding");
	});
});
