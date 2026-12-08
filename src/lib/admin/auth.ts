/**
 * Admin auth. Cloudflare Access sits in front of the Worker and adds a signed
 * JWT (`Cf-Access-Jwt-Assertion`) to every request it lets through. Cloudflare's
 * docs say a Worker behind Access must still verify it, so every admin request
 * does, here: one helper, used by worker.ts and by every admin route handler.
 *
 * Config (wrangler vars): ACCESS_TEAM_DOMAIN (<team>.cloudflareaccess.com),
 * ACCESS_AUD (the Access application's AUD tag) and ADMIN_EMAILS (comma-separated:
 * the only accounts allowed in, even if the Access policy is ever widened).
 * Missing config fails closed.
 * ADMIN_DEV_EMAIL (.dev.vars only) skips the check, and only on localhost.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export interface AccessConfig {
	teamDomain?: string;
	aud?: string;
	/** Lowercased. Empty or missing = nobody (fails closed). */
	allowedEmails?: string[];
	devEmail?: string;
}

export type AdminResult = { ok: true; email: string } | { ok: false; status: 401 | 403 | 503; error: string };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** `team.cloudflareaccess.com` or `https://team.cloudflareaccess.com/` -> `https://team.cloudflareaccess.com`. */
export function accessIssuer(teamDomain: string): string {
	const host = teamDomain.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
	return `https://${host}`;
}

// Signing keys, fetched once per isolate and refreshed by jose when they rotate.
const keySets = new Map<string, JWTVerifyGetKey>();
function remoteKeys(issuer: string): JWTVerifyGetKey {
	let keys = keySets.get(issuer);
	if (!keys) {
		keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
		keySets.set(issuer, keys);
	}
	return keys;
}

/** `"A@x.com, b@y.com"` -> `["a@x.com", "b@y.com"]`. */
export function parseEmailList(value: string | undefined): string[] {
	return (value ?? "")
		.split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
}

export function configFromEnv(env: {
	ACCESS_TEAM_DOMAIN?: string;
	ACCESS_AUD?: string;
	ADMIN_EMAILS?: string;
	ADMIN_DEV_EMAIL?: string;
}): AccessConfig {
	return {
		teamDomain: env.ACCESS_TEAM_DOMAIN,
		aud: env.ACCESS_AUD,
		allowedEmails: parseEmailList(env.ADMIN_EMAILS),
		devEmail: env.ADMIN_DEV_EMAIL,
	};
}

/** `keys` is injectable for tests; production uses the team's published keys. */
export async function verifyAdmin(request: Request, config: AccessConfig, keys?: JWTVerifyGetKey): Promise<AdminResult> {
	const { hostname } = new URL(request.url);
	if (config.devEmail && LOCAL_HOSTS.has(hostname)) return { ok: true, email: config.devEmail };

	if (!config.teamDomain || !config.aud || !config.allowedEmails?.length) {
		return { ok: false, status: 503, error: "Admin login isn't configured." };
	}
	const token = request.headers.get("cf-access-jwt-assertion");
	if (!token) return { ok: false, status: 401, error: "Not signed in." };

	const issuer = accessIssuer(config.teamDomain);
	try {
		const { payload } = await jwtVerify(token, keys ?? remoteKeys(issuer), {
			issuer,
			audience: config.aud,
			algorithms: ["RS256"],
		});
		const email = typeof payload.email === "string" ? payload.email : "";
		if (!email) return { ok: false, status: 401, error: "Not signed in." };
		if (!config.allowedEmails.includes(email.toLowerCase())) {
			return { ok: false, status: 403, error: "This account can't use the admin." };
		}
		return { ok: true, email };
	} catch {
		return { ok: false, status: 401, error: "Not signed in." };
	}
}

export function isAdminPath(pathname: string): boolean {
	// Also `/admin.rsc`, `/admin.txt` and similar variants Next may request.
	return /^\/(admin|api\/admin)(\/|\.|$)/i.test(pathname);
}

export function unauthorized(result: Extract<AdminResult, { ok: false }>): Response {
	return Response.json({ error: result.error }, { status: result.status, headers: { "cache-control": "no-store" } });
}
