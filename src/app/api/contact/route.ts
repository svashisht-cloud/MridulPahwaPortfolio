import { getCloudflareContext } from "@opennextjs/cloudflare";
import { contactEmailText, contactLooksLikeBot, oneLine, parseContact } from "@/lib/contact";
import { clientIp, contactFormConfig, verifyTurnstile, withinRateLimits } from "@/lib/contact-guard";
import { readJsonBody } from "@/lib/json-body";

export const dynamic = "force-dynamic";

/** The form shows only when this says available; the site key is public. */
export async function GET() {
	const { env } = getCloudflareContext();
	const config = contactFormConfig(env);
	return Response.json(
		config ? { available: true, turnstileSiteKey: config.siteKey } : { available: false },
		{ headers: { "cache-control": "no-store" } },
	);
}

const UNAVAILABLE = "The form isn't connected yet. Please use WhatsApp or email for now.";

/**
 * POST /api/contact: validate, check for spam, then email the enquiry to Mridul
 * through the `send_email` binding (Cloudflare Email Sending). The binding can
 * only send to `CONTACT_TO_EMAIL` (its `destination_address` in wrangler.jsonc).
 * Order: cheap checks first (body, honeypot, rate limits, fields), then one
 * Turnstile subrequest, then the send.
 */
export async function POST(request: Request) {
	const body = await readJsonBody(request, 20_000);
	if (!body.ok) return Response.json({ error: body.status === 413 ? "Message too large." : body.error }, { status: body.status });
	const raw = body.value;

	const { data, errors } = parseContact(raw);
	// Honeypot filled or sent inhumanly fast: pretend success so bots learn nothing.
	if (contactLooksLikeBot(data)) return Response.json({ ok: true });

	const { env } = getCloudflareContext();
	const config = contactFormConfig(env);
	if (!config) {
		console.error("contact: email delivery or Turnstile not configured");
		return Response.json({ error: UNAVAILABLE }, { status: 503 });
	}

	const ip = clientIp(request);
	if (!(await withinRateLimits(env, ip ?? "unknown"))) {
		return Response.json(
			{ error: "Too many messages just now. Please wait a minute and try again, or use WhatsApp." },
			{ status: 429, headers: { "retry-after": "60" } },
		);
	}

	if (Object.keys(errors).length) {
		return Response.json({ error: "Please fix the highlighted fields.", errors }, { status: 422 });
	}

	const token = (raw as { turnstileToken?: unknown } | null)?.turnstileToken;
	if (!(await verifyTurnstile(token, config.secret, ip))) {
		return Response.json(
			{ error: "We couldn't confirm you're not a bot. Please try again.", retryTurnstile: true },
			{ status: 403 },
		);
	}

	try {
		await config.delivery.mailer.send({
			from: { name: "Portfolio contact form", email: config.delivery.from },
			to: config.delivery.to,
			replyTo: { name: oneLine(data.name), email: data.email },
			subject: `New enquiry from ${oneLine(data.name)}${data.shootType ? ` (${data.shootType})` : ""}`,
			text: contactEmailText(data),
		});
	} catch (err) {
		console.error("contact: send failed", (err as { code?: unknown })?.code ?? "", err);
		return Response.json(
			{ error: "Sorry, the message couldn't be sent. Please try WhatsApp or email." },
			{ status: 502 },
		);
	}

	return Response.json({ ok: true });
}
