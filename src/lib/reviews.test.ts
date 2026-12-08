import { describe, expect, it } from "vitest";
import { REVIEW_LIMITS, isReviewCode, looksLikeBot, newReviewCode, parseReview, parseReviewLink, parseReviewPatch } from "./reviews";

const good = { name: "  Aanya   & Kabir ", body: "We loved every single photo. Thank you so much!", rating: 5, consent: true, event: "Wedding" };

describe("parseReview", () => {
	it("cleans a good review", () => {
		const { data, errors } = parseReview({ ...good, email: "a@b.co", code: "abcdef2345" });
		expect(errors).toEqual({});
		expect(data).toMatchObject({ name: "Aanya & Kabir", rating: 5, consent: true, email: "a@b.co", event: "Wedding", city: null, code: "abcdef2345" });
	});

	it("needs a name and enough words, within the limit", () => {
		expect(parseReview({ ...good, name: " " }).errors.name).toBeTruthy();
		expect(parseReview({ ...good, body: "Great!" }).errors.body).toMatch(/at least/);
		expect(parseReview({ ...good, body: "x".repeat(REVIEW_LIMITS.bodyMax + 1) }).errors.body).toMatch(/under/);
	});

	it("checks the rating and email only when given", () => {
		expect(parseReview({ ...good, rating: null }).errors).toEqual({});
		expect(parseReview({ ...good, rating: 6 }).errors.rating).toBeTruthy();
		expect(parseReview({ ...good, rating: 2.5 }).errors.rating).toBeTruthy();
		expect(parseReview({ ...good, email: "nope" }).errors.email).toBeTruthy();
	});

	it("keeps paragraphs, collapses runs of blank lines", () => {
		expect(parseReview({ ...good, body: "First paragraph here.\r\n\r\n\r\n\r\nSecond  one   here." }).data.body).toBe("First paragraph here.\n\nSecond one here.");
	});

	it("drops a bad link code and consent that isn't exactly true", () => {
		const { data } = parseReview({ ...good, code: "../etc", consent: "yes" });
		expect(data.code).toBeNull();
		expect(data.consent).toBe(false);
	});
});

describe("looksLikeBot", () => {
	const now = 1_000_000;
	it("catches the honeypot and too-fast sends", () => {
		expect(looksLikeBot(parseReview({ ...good, website: "spam.com" }).data, now)).toBe(true);
		expect(looksLikeBot(parseReview({ ...good, startedAt: now - 1000 }).data, now)).toBe(true);
		expect(looksLikeBot(parseReview({ ...good, startedAt: now - 60_000 }).data, now)).toBe(false);
		expect(looksLikeBot(parseReview(good).data, now)).toBe(false);
	});
});

describe("parseReviewPatch", () => {
	it("only takes the fields given", () => {
		expect(parseReviewPatch({ status: "approved" })).toEqual({ data: { status: "approved" }, errors: {} });
		expect(parseReviewPatch({ featured: true, projectId: "" }).data).toEqual({ featured: true, projectId: null });
	});
	it("rejects bad values", () => {
		expect(parseReviewPatch({ status: "live" }).errors.status).toBeTruthy();
		expect(parseReviewPatch({ projectId: "a b" }).errors.projectId).toBeTruthy();
		expect(parseReviewPatch({ rating: 9 }).errors.rating).toBeTruthy();
	});
	it("needs a name and text when creating", () => {
		const { errors } = parseReviewPatch({}, { create: true });
		expect(Object.keys(errors).sort()).toEqual(["body", "name"]);
	});
});

describe("review links", () => {
	it("makes valid codes", () => {
		const a = newReviewCode();
		expect(isReviewCode(a)).toBe(true);
		expect(a).toHaveLength(10);
		expect(newReviewCode()).not.toBe(a);
		expect(isReviewCode("ABC")).toBe(false);
	});
	it("parses a new link", () => {
		expect(parseReviewLink({ projectId: "p1", label: " Riya " }).data).toEqual({ projectId: "p1", label: "Riya" });
		expect(parseReviewLink({}).data).toEqual({ projectId: null, label: null });
	});
});
