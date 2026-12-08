import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { accessIssuer, configFromEnv, isAdminPath, parseEmailList, verifyAdmin, type AccessConfig } from "./auth";

const TEAM = "team.cloudflareaccess.com";
const AUD = "aud-tag-123";
const CONFIG: AccessConfig = { teamDomain: TEAM, aud: AUD, allowedEmails: ["mridul@example.com", "shubh@example.com"] };

let keys: ReturnType<typeof createLocalJWKSet>;
let sign: (claims?: Record<string, unknown>, opts?: { iss?: string; aud?: string; exp?: string }) => Promise<string>;
let otherSign: () => Promise<string>;

beforeAll(async () => {
	const { publicKey, privateKey } = await generateKeyPair("RS256");
	const other = await generateKeyPair("RS256");
	const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
	keys = createLocalJWKSet({ keys: [jwk] });
	sign = (claims = { email: "mridul@example.com" }, opts = {}) =>
		new SignJWT(claims)
			.setProtectedHeader({ alg: "RS256", kid: "k1" })
			.setIssuer(opts.iss ?? `https://${TEAM}`)
			.setAudience(opts.aud ?? AUD)
			.setIssuedAt()
			.setExpirationTime(opts.exp ?? "1h")
			.sign(privateKey);
	otherSign = () =>
		new SignJWT({ email: "x@example.com" })
			.setProtectedHeader({ alg: "RS256", kid: "k1" })
			.setIssuer(`https://${TEAM}`)
			.setAudience(AUD)
			.setExpirationTime("1h")
			.sign(other.privateKey);
});

const req = (token?: string, host = "mridul-portfolio.example.workers.dev") =>
	new Request(`https://${host}/api/admin/projects`, { headers: token ? { "cf-access-jwt-assertion": token } : {} });

describe("verifyAdmin", () => {
	it("accepts a valid Access token and returns the email", async () => {
		expect(await verifyAdmin(req(await sign()), CONFIG, keys)).toEqual({ ok: true, email: "mridul@example.com" });
	});

	it("rejects a missing, foreign-signed, wrong-audience, wrong-issuer or expired token", async () => {
		const cases = [
			req(),
			req(await otherSign()),
			req(await sign(undefined, { aud: "someone-else" })),
			req(await sign(undefined, { iss: "https://evil.cloudflareaccess.com" })),
			req(await sign(undefined, { exp: "-1m" })),
			req(await sign({})), // no email
		];
		for (const r of cases) expect(await verifyAdmin(r, CONFIG, keys)).toMatchObject({ ok: false, status: 401 });
	});

	it("fails closed when Access isn't configured", async () => {
		expect(await verifyAdmin(req(await sign()), { teamDomain: TEAM, allowedEmails: ["mridul@example.com"] }, keys)).toMatchObject({ ok: false, status: 503 });
		expect(await verifyAdmin(req(await sign()), { teamDomain: TEAM, aud: AUD }, keys)).toMatchObject({ ok: false, status: 503 });
		expect(await verifyAdmin(req(await sign()), { ...CONFIG, allowedEmails: [] }, keys)).toMatchObject({ ok: false, status: 503 });
	});

	it("lets in only the allowed emails, ignoring case", async () => {
		expect(await verifyAdmin(req(await sign({ email: "Shubh@Example.com" })), CONFIG, keys)).toEqual({ ok: true, email: "Shubh@Example.com" });
		expect(await verifyAdmin(req(await sign({ email: "stranger@example.com" })), CONFIG, keys)).toMatchObject({ ok: false, status: 403 });
	});

	it("honours the dev bypass only on localhost", async () => {
		const dev = { ...CONFIG, devEmail: "dev@localhost" };
		expect(await verifyAdmin(req(undefined, "localhost:3000"), dev, keys)).toEqual({ ok: true, email: "dev@localhost" });
		expect(await verifyAdmin(req(undefined, "127.0.0.1:8787"), dev, keys)).toEqual({ ok: true, email: "dev@localhost" });
		expect(await verifyAdmin(req(), dev, keys)).toMatchObject({ ok: false, status: 401 });
	});
});

describe("helpers", () => {
	it("parses the allowed email list", () => {
		expect(parseEmailList(" A@x.com, b@y.com ,, ")).toEqual(["a@x.com", "b@y.com"]);
		expect(parseEmailList(undefined)).toEqual([]);
		expect(configFromEnv({ ADMIN_EMAILS: "M@x.com" }).allowedEmails).toEqual(["m@x.com"]);
	});

	it("normalises the team domain", () => {
		expect(accessIssuer("https://team.cloudflareaccess.com/")).toBe("https://team.cloudflareaccess.com");
		expect(accessIssuer(TEAM)).toBe("https://team.cloudflareaccess.com");
	});

	it("matches admin paths and their variants only", () => {
		for (const p of ["/admin", "/admin/", "/admin.rsc", "/ADMIN", "/api/admin", "/api/admin/upload"]) expect(isAdminPath(p)).toBe(true);
		for (const p of ["/", "/administrator", "/work/admin", "/api/contact", "/api/administer"]) expect(isAdminPath(p)).toBe(false);
	});
});
