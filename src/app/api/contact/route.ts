import { getCloudflareContext } from "@opennextjs/cloudflare";
import { contactEmailText, oneLine, parseContact } from "@/lib/contact";

/**
 * POST /api/contact: validate, then email the enquiry to Mridul through the
 * Workers `send_email` binding (Cloudflare Email Routing). Light on CPU:
 * one JSON parse and one binding call.
 */
export async function POST(request: Request) {
	if (!request.headers.get("content-type")?.includes("application/json")) {
		return Response.json({ error: "Expected JSON." }, { status: 415 });
	}
	const length = Number(request.headers.get("content-length") ?? 0);
	if (length > 20_000) return Response.json({ error: "Message too large." }, { status: 413 });

	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		return Response.json({ error: "Invalid request." }, { status: 400 });
	}

	const { data, errors } = parseContact(raw);
	// Honeypot filled: pretend success so bots learn nothing.
	if (data.website) return Response.json({ ok: true });
	if (Object.keys(errors).length) {
		return Response.json({ error: "Please fix the highlighted fields.", errors }, { status: 422 });
	}

	const { env } = getCloudflareContext();
	if (!env.SEND_EMAIL || !env.CONTACT_TO_EMAIL || !env.CONTACT_FROM_EMAIL) {
		console.error("contact: email binding or addresses not configured");
		return Response.json(
			{ error: "The form isn't connected yet. Please use WhatsApp or email for now." },
			{ status: 503 },
		);
	}

	try {
		await env.SEND_EMAIL.send({
			from: { name: "Portfolio contact form", email: env.CONTACT_FROM_EMAIL },
			to: env.CONTACT_TO_EMAIL,
			replyTo: { name: oneLine(data.name), email: data.email },
			subject: `New enquiry from ${oneLine(data.name)}${data.shootType ? ` (${data.shootType})` : ""}`,
			text: contactEmailText(data),
		});
	} catch (err) {
		console.error("contact: send failed", err);
		return Response.json(
			{ error: "Sorry, the message couldn't be sent. Please try WhatsApp or email." },
			{ status: 502 },
		);
	}

	return Response.json({ ok: true });
}
