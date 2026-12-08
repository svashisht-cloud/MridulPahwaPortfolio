import { getCloudflareContext } from "@opennextjs/cloudflare";
import { oneLine } from "@/lib/contact";
import type { Db } from "@/lib/data/queries";
import { TooManyReviewsError, insertFormReview } from "@/lib/data/reviews";
import { looksLikeBot, parseReview } from "@/lib/reviews";

/**
 * POST /api/reviews: a customer's review from /review or /review/<code>. It is
 * stored as "new" and shows nowhere until Mridul approves it in the admin, so
 * nothing re-renders here. Light on CPU: one JSON parse, one batch, one insert,
 * and an optional email to Mridul.
 */
export async function POST(request: Request) {
	if (!request.headers.get("content-type")?.includes("application/json")) {
		return Response.json({ error: "Expected JSON." }, { status: 415 });
	}
	const length = Number(request.headers.get("content-length") ?? 0);
	if (length > 20_000) return Response.json({ error: "That's a little too long." }, { status: 413 });

	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		return Response.json({ error: "Invalid request." }, { status: 400 });
	}

	const { data, errors } = parseReview(raw);
	// Honeypot filled or sent inhumanly fast: pretend it worked so bots learn nothing.
	if (looksLikeBot(data)) return Response.json({ ok: true });
	if (Object.keys(errors).length) return Response.json({ error: "Please fix the highlighted fields.", errors }, { status: 422 });

	const { env } = getCloudflareContext();
	if (!env.DB) return Response.json({ error: "Reviews aren't connected yet. Please try again later." }, { status: 503 });
	try {
		await insertFormReview(env.DB as unknown as Db, data);
	} catch (err) {
		if (err instanceof TooManyReviewsError) {
			return Response.json({ error: "We can't take more reviews right now. Please try again in a day or two." }, { status: 503 });
		}
		console.error("reviews: insert failed", err);
		return Response.json({ error: "Sorry, that didn't go through. Please try again." }, { status: 500 });
	}

	// A heads-up for Mridul. Optional: the review is saved either way.
	if (env.SEND_EMAIL && env.CONTACT_TO_EMAIL && env.CONTACT_FROM_EMAIL) {
		try {
			await env.SEND_EMAIL.send({
				from: { name: "Portfolio reviews", email: env.CONTACT_FROM_EMAIL },
				to: env.CONTACT_TO_EMAIL,
				subject: `New review from ${oneLine(data.name)}${data.rating ? ` (${data.rating}★)` : ""}`,
				text: `${oneLine(data.name)} left a review${data.event ? ` (${oneLine(data.event)})` : ""}:\n\n${data.body}\n\nApprove or hide it in the admin, under Reviews.`,
			});
		} catch (err) {
			console.error("reviews: notify failed", err);
		}
	}

	return Response.json({ ok: true });
}
