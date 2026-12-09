import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TURNSTILE_VERIFY_URL } from "@/lib/contact-guard";
import { GET, POST } from "./route";

const { env, send, ipLimit, siteLimit } = vi.hoisted(() => {
	const send = vi.fn();
	const ipLimit = vi.fn();
	const siteLimit = vi.fn();
	return {
		send,
		ipLimit,
		siteLimit,
		env: {
			SEND_EMAIL: { send } as unknown,
			CONTACT_FROM_EMAIL: "",
			CONTACT_TO_EMAIL: "",
			TURNSTILE_SITE_KEY: "",
			TURNSTILE_SECRET_KEY: "",
			CONTACT_IP_LIMIT: { limit: ipLimit } as unknown,
			CONTACT_SITE_LIMIT: { limit: siteLimit } as unknown,
		} as Record<string, unknown>,
	};
});
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env }) }));

const verify = vi.fn();

const enquiry = (extra: Record<string, unknown> = {}, ip = "203.0.113.7") =>
	new Request("https://portfolio.test/api/contact", {
		method: "POST",
		headers: { "content-type": "application/json", "cf-connecting-ip": ip },
		body: JSON.stringify({
			name: "Riya",
			email: "riya@customer.test",
			message: "Is your studio available next month?",
			startedAt: Date.now() - 60_000,
			turnstileToken: "token-ok",
			...extra,
		}),
	});

describe("enquiry form", () => {
	beforeEach(() => {
		Object.assign(env, {
			SEND_EMAIL: { send },
			CONTACT_FROM_EMAIL: "enquiries@studio.test",
			CONTACT_TO_EMAIL: "info@studio.test",
			TURNSTILE_SITE_KEY: "site-key",
			TURNSTILE_SECRET_KEY: "secret-key",
			CONTACT_IP_LIMIT: { limit: ipLimit },
			CONTACT_SITE_LIMIT: { limit: siteLimit },
		});
		send.mockReset().mockResolvedValue({ messageId: "m1" });
		ipLimit.mockReset().mockResolvedValue({ success: true });
		siteLimit.mockReset().mockResolvedValue({ success: true });
		verify.mockReset().mockResolvedValue(Response.json({ success: true }));
		vi.stubGlobal("fetch", verify);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("offers the form with the public site key, never the secret", async () => {
		const body = await (await GET()).json();
		expect(body).toEqual({ available: true, turnstileSiteKey: "site-key" });
		expect(JSON.stringify(body)).not.toContain("secret-key");
	});

	it("sends to the inbox from the site address, with the visitor as reply-to", async () => {
		expect((await POST(enquiry())).status).toBe(200);
		expect(send).toHaveBeenCalledWith(expect.objectContaining({
			from: { email: "enquiries@studio.test", name: "Portfolio contact form" },
			to: "info@studio.test",
			replyTo: { email: "riya@customer.test", name: "Riya" },
		}));
	});

	it("checks the Turnstile token with the secret and the visitor's IP", async () => {
		await POST(enquiry());
		const [url, init] = verify.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(TURNSTILE_VERIFY_URL);
		const form = new URLSearchParams(init.body as URLSearchParams);
		expect(Object.fromEntries(form)).toEqual({ secret: "secret-key", response: "token-ok", remoteip: "203.0.113.7" });
		expect(ipLimit).toHaveBeenCalledWith({ key: "contact:203.0.113.7" });
	});

	it.each([
		["Turnstile rejects the token", () => verify.mockResolvedValue(Response.json({ success: false, "error-codes": ["invalid-input-response"] }))],
		["siteverify is down", () => verify.mockRejectedValue(new Error("network"))],
		["siteverify answers 500", () => verify.mockResolvedValue(new Response("", { status: 500 }))],
	])("refuses when %s", async (_, setup) => {
		setup();
		const res = await POST(enquiry());
		expect(res.status).toBe(403);
		expect(await res.json()).toMatchObject({ retryTurnstile: true });
		expect(send).not.toHaveBeenCalled();
	});

	it.each([undefined, "", 42, "x".repeat(2049)])("refuses a missing or malformed token %#", async (token) => {
		expect((await POST(enquiry({ turnstileToken: token }))).status).toBe(403);
		expect(verify).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it.each([
		["the visitor's IP", ipLimit],
		["the whole site", siteLimit],
	])("answers 429 when %s is over its limit", async (_, limiter) => {
		limiter.mockResolvedValue({ success: false });
		const res = await POST(enquiry());
		expect(res.status).toBe(429);
		expect(res.headers.get("retry-after")).toBe("60");
		expect(verify).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it("fails closed when the rate limiter errors or is missing", async () => {
		ipLimit.mockRejectedValue(new Error("down"));
		expect((await POST(enquiry())).status).toBe(429);
		ipLimit.mockResolvedValue({ success: true });
		env.CONTACT_SITE_LIMIT = undefined;
		expect((await POST(enquiry())).status).toBe(429);
		expect(send).not.toHaveBeenCalled();
	});

	it.each([
		["the honeypot is filled", { website: "spam.test" }],
		["it was sent within 3 seconds of loading", { startedAt: Date.now() - 1000 }],
	])("fakes success and sends nothing when %s", async (_, extra) => {
		const res = await POST(enquiry(extra));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(ipLimit).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it("rejects invalid fields without spending a Turnstile check", async () => {
		const res = await POST(enquiry({ email: "nope" }));
		expect(res.status).toBe(422);
		expect(verify).not.toHaveBeenCalled();
	});

	it("reports a failed send as 502", async () => {
		send.mockRejectedValue(Object.assign(new Error("not verified"), { code: "E_RECIPIENT_NOT_ALLOWED" }));
		expect((await POST(enquiry())).status).toBe(502);
	});

	it.each([
		["no sender", { CONTACT_FROM_EMAIL: "" }],
		["a bad sender", { CONTACT_FROM_EMAIL: "bad-address" }],
		["an example.com sender", { CONTACT_FROM_EMAIL: "contact@example.com" }],
		["no Turnstile site key", { TURNSTILE_SITE_KEY: "" }],
		["no Turnstile secret", { TURNSTILE_SECRET_KEY: " " }],
		["no email binding", { SEND_EMAIL: undefined }],
	])("hides the form and refuses with %s", async (_, patch) => {
		Object.assign(env, patch);
		expect(await (await GET()).json()).toEqual({ available: false });
		expect((await POST(enquiry())).status).toBe(503);
		expect(send).not.toHaveBeenCalled();
	});
});
