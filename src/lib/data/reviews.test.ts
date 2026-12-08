import { beforeEach, describe, expect, it } from "vitest";
import { parseReview } from "../reviews";
import { ValidationError } from "./admin";
import { queryHome, queryProject } from "./queries";
import {
	ExpiredLinkError,
	TooManyReviewsError,
	adminCreateReview,
	adminCreateReviewLink,
	adminDeleteReview,
	adminDeleteReviewLink,
	adminGetReview,
	adminListReviewLinks,
	adminListReviews,
	adminReorderReviews,
	adminSetReviewLinkActive,
	adminUpdateReview,
	insertFormReview,
	queryReviewLink,
	queryReviews,
	reviewProjectSlug,
} from "./reviews";
import { createTestDb, type TestDb } from "./sqlite-test-db";

let db: TestDb;
beforeEach(() => {
	db = createTestDb();
});

const form = (extra: Record<string, unknown> = {}) =>
	parseReview({ name: "Riya", body: "Wonderful from start to finish, thank you!", rating: 5, consent: true, ...extra }).data;

describe("public reviews", () => {
	it("home shows approved, featured reviews in order, with their project", async () => {
		const { reviews } = await queryHome(db);
		expect(reviews.map((r) => r.id)).toEqual(["sample-review-1", "sample-review-2"]);
		expect(reviews[0].project).toMatchObject({ slug: "late-summer-light", title: "Late Summer Light" });
		expect(reviews[0].project?.cover?.r2Key).toMatch(/^photos\//);
		expect(reviews[0]).not.toHaveProperty("email");
	});

	it("new and hidden reviews never show", async () => {
		await insertFormReview(db, form());
		await adminUpdateReview(db, "sample-review-2", { status: "hidden" });
		expect((await queryReviews(db)).map((r) => r.id)).toEqual(["sample-review-1"]);
		expect((await queryHome(db)).reviews.map((r) => r.id)).toEqual(["sample-review-1"]);
	});

	it("an approved review without the customer's permission never shows", async () => {
		await adminUpdateReview(db, "sample-review-1", { consent: false });
		expect((await queryReviews(db)).map((r) => r.id)).not.toContain("sample-review-1");
		expect((await queryHome(db)).reviews.map((r) => r.id)).not.toContain("sample-review-1");
		expect((await queryProject(db, "late-summer-light"))?.reviews.map((r) => r.id)).not.toContain("sample-review-1");
	});

	it("a project page gets its own reviews", async () => {
		const data = await queryProject(db, "the-gathering");
		expect(data?.reviews.map((r) => r.id)).toEqual(["sample-review-2"]);
		expect((await queryProject(db, "winter-notes"))?.reviews).toEqual([]);
	});

	it("a review on a draft project shows without its project", async () => {
		await adminUpdateReview(db, "sample-review-1", { projectId: "sample-archive-draft" });
		const r = (await queryReviews(db)).find((x) => x.id === "sample-review-1");
		expect(r?.project).toBeNull();
		expect(await reviewProjectSlug(db, "sample-archive-draft")).toBeNull();
	});
});

describe("the review form", () => {
	it("stores a new review, attached through its link", async () => {
		const link = await adminCreateReviewLink(db, { projectId: "sample-winter-notes", label: "Riya" });
		await insertFormReview(db, form({ code: link.code }));
		const [r] = (await adminListReviews(db)).filter((x) => x.status === "new");
		expect(r).toMatchObject({ name: "Riya", source: "form", projectId: "sample-winter-notes", linkId: link.id, consent: true, featured: false });
		expect((await adminListReviewLinks(db))[0].reviewCount).toBe(1);
	});

	it("refuses a switched-off link instead of losing its project", async () => {
		const link = await adminCreateReviewLink(db, { projectId: "sample-winter-notes", label: null });
		await adminSetReviewLinkActive(db, link.id, false);
		await expect(insertFormReview(db, form({ code: link.code }))).rejects.toBeInstanceOf(ExpiredLinkError);
		expect((await adminListReviews(db)).some((r) => r.status === "new")).toBe(false);
	});

	it("refuses when too many reviews are waiting", async () => {
		await db.prepare(
			`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
			 INSERT INTO reviews (id, name, body, created_at, updated_at) SELECT 'f' || i, 'x', 'y', 't', 't' FROM n`,
		).all();
		await expect(insertFormReview(db, form())).rejects.toBeInstanceOf(TooManyReviewsError);
	});
});

describe("admin reviews", () => {
	it("adds, edits, features, reorders and deletes", async () => {
		const id = await adminCreateReview(db, { name: "Maya", body: "Thank you!", rating: 4, status: "approved", featured: true });
		expect(await adminGetReview(db, id)).toMatchObject({ source: "admin", status: "approved", consent: true, featured: true });
		expect((await queryHome(db)).reviews.at(-1)?.id).toBe(id);

		await adminReorderReviews(db, [id, "sample-review-1", "sample-review-2"]);
		expect((await queryHome(db)).reviews[0].id).toBe(id);

		await adminUpdateReview(db, id, { body: "Fixed typo", projectId: null });
		expect((await adminGetReview(db, id))?.body).toBe("Fixed typo");

		expect(await adminDeleteReview(db, id)).toBe(true);
		expect(await adminGetReview(db, id)).toBeNull();
		expect(await adminDeleteReview(db, id)).toBe(false);
	});

	it("re-saving a review already on home keeps its place; a newly featured one goes last", async () => {
		const order = async () => (await queryHome(db)).reviews.map((r) => r.id);
		const before = await order();
		await adminUpdateReview(db, before[0], { featured: true, body: "Edited" });
		expect(await order()).toEqual(before);
		const id = await adminCreateReview(db, { name: "Maya", body: "Thanks", status: "approved", featured: false });
		await adminUpdateReview(db, id, { featured: true });
		expect((await order()).at(-1)).toBe(id);
	});

	it("rejects a project that doesn't exist", async () => {
		await expect(adminUpdateReview(db, "sample-review-1", { projectId: "nope" })).rejects.toBeInstanceOf(ValidationError);
	});
});

describe("review links", () => {
	it("looks up active links only", async () => {
		const link = await adminCreateReviewLink(db, { projectId: "sample-late-summer-light", label: null });
		expect(await queryReviewLink(db, link.code)).toMatchObject({ code: link.code, project: { title: "Late Summer Light" } });
		expect((await queryReviewLink(db, link.code))?.project?.cover).not.toBeNull();

		expect(await adminSetReviewLinkActive(db, link.id, false)).toBe(link.code);
		expect(await queryReviewLink(db, link.code)).toBeNull();
		expect(await adminDeleteReviewLink(db, link.id)).toBe(link.code);
		expect(await adminDeleteReviewLink(db, link.id)).toBeNull();
	});
});
