import { getCloudflareContext } from "@opennextjs/cloudflare";
import { contactEmailText, oneLine, parseContact } from "@/lib/contact";
import { readJsonBody } from "@/lib/json-body";

/**
 * POST /api/contact: validate, then email the enquiry to Mridul through the
 * Workers `send_email` binding (Cloudflare Email Routing). Light on CPU:
 * one JSON parse and one binding call.
 */
export async function POST(request: Request) {
	const body = await readJsonBody(request, 20_000);
	if (!body.ok) return Response.json({ error: body.status === 413 ? "Message too large." : body.error }, { status: body.status });
	const raw = body.value;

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
