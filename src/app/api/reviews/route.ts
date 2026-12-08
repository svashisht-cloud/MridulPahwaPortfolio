import { getCloudflareContext } from "@opennextjs/cloudflare";
import { oneLine } from "@/lib/contact";
import type { Db } from "@/lib/data/queries";
import { ExpiredLinkError, TooManyReviewsError, insertFormReview } from "@/lib/data/reviews";
import { contactDelivery } from "@/lib/contact-delivery";
import { readJsonBody } from "@/lib/json-body";
import { looksLikeBot, parseReview } from "@/lib/reviews";

/**
 * POST /api/reviews: a customer's review from /review or /review/<code>. It is
 * stored as "new" and shows nowhere until Mridul approves it in the admin, so
 * nothing re-renders here. Light on CPU: one JSON parse, one batch, one insert,
 * and an optional email to Mridul.
 */
export async function POST(request: Request) {
	const body = await readJsonBody(request, 20_000);
	if (!body.ok) return Response.json({ error: body.status === 413 ? "That's a little too long." : body.error }, { status: body.status });
	const raw = body.value;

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
		if (err instanceof ExpiredLinkError) {
			return Response.json(
				{ error: "This review link has been switched off. Please ask for a new one, or copy your words and use the general review page (/review)." },
				{ status: 410 },
			);
		}
		console.error("reviews: insert failed", err);
		return Response.json({ error: "Sorry, that didn't go through. Please try again." }, { status: 500 });
	}

	// A heads-up for Mridul. Optional: the review is saved either way.
	const delivery = contactDelivery(env);
	if (delivery) {
		try {
			await delivery.mailer.send({
				from: { name: "Portfolio reviews", email: delivery.from },
				to: delivery.to,
				subject: `New review from ${oneLine(data.name)}${data.rating ? ` (${data.rating}★)` : ""}`,
				text: `${oneLine(data.name)} left a review${data.event ? ` (${oneLine(data.event)})` : ""}:\n\n${data.body}\n\nApprove or hide it in the admin, under Reviews.`,
			});
		} catch (err) {
			console.error("reviews: notify failed", err);
		}
	}

	return Response.json({ ok: true });
}
