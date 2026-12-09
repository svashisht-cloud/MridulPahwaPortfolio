/**
 * Spam protection for the enquiry form (/api/contact), on top of the honeypot
 * and fill-time check in `contact.ts`:
 *   - Turnstile: the browser gets a token from Cloudflare's widget; the Worker
 *     checks it with siteverify before sending.
 *   - Rate limits (Workers Rate Limiting bindings): per visitor IP, and for the
 *     whole site, so a flood can't fill Mridul's inbox or the sending quota.
 * The form is offered only when email delivery AND Turnstile are configured.
 */
import { contactDelivery } from "./contact-delivery";

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Turnstile tokens are at most 2048 characters. */
const MAX_TOKEN = 2048;

interface RateLimiter {
	limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface ContactFormEnv {
	SEND_EMAIL?: SendEmail;
	CONTACT_FROM_EMAIL?: string;
	CONTACT_TO_EMAIL?: string;
	TURNSTILE_SITE_KEY?: string;
	TURNSTILE_SECRET_KEY?: string;
	CONTACT_IP_LIMIT?: RateLimiter;
	CONTACT_SITE_LIMIT?: RateLimiter;
}

/** Everything the form needs, or null: then the form stays hidden and POST answers 503. */
export function contactFormConfig(env: ContactFormEnv) {
	const delivery = contactDelivery(env);
	const siteKey = env.TURNSTILE_SITE_KEY?.trim();
	const secret = env.TURNSTILE_SECRET_KEY?.trim();
	if (!delivery || !siteKey || !secret) return null;
	return { delivery, siteKey, secret };
}

/**
 * True when this request may send. Fails closed: a missing binding or a limiter
 * error refuses the message (the page still offers WhatsApp and email).
 */
export async function withinRateLimits(env: ContactFormEnv, ip: string): Promise<boolean> {
	if (!env.CONTACT_IP_LIMIT || !env.CONTACT_SITE_LIMIT) return false;
	try {
		const [perIp, site] = await Promise.all([
			env.CONTACT_IP_LIMIT.limit({ key: `contact:${ip}` }),
			env.CONTACT_SITE_LIMIT.limit({ key: "contact" }),
		]);
		return perIp.success && site.success;
	} catch (err) {
		console.error("contact: rate limiter failed", err);
		return false;
	}
}

/** Checks a Turnstile token with Cloudflare. Any failure (bad token, network, timeout) is false. */
export async function verifyTurnstile(
	token: unknown,
	secret: string,
	ip: string | null,
	fetcher: typeof fetch = fetch,
): Promise<boolean> {
	if (typeof token !== "string" || !token || token.length > MAX_TOKEN) return false;
	const form = new URLSearchParams({ secret, response: token });
	if (ip) form.set("remoteip", ip);
	try {
		const res = await fetcher(TURNSTILE_VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(5000) });
		if (!res.ok) return false;
		const out = (await res.json()) as { success?: unknown; "error-codes"?: unknown };
		if (out.success !== true) console.warn("contact: turnstile rejected", out["error-codes"]);
		return out.success === true;
	} catch (err) {
		console.error("contact: turnstile check failed", err);
		return false;
	}
}

/** Cloudflare sets this on every request; absent only in tests and local tools. */
export const clientIp = (request: Request) => request.headers.get("cf-connecting-ip");
