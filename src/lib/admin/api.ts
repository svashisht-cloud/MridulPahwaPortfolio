/**
 * Shared plumbing for /api/admin/* route handlers: auth, JSON in and out,
 * error mapping, R2 clean-up and publishing (page revalidation).
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drainMediaCleanup } from "../media/cleanup";
import { readJsonBody } from "../json-body";
import { ConflictError, ValidationError, type PublishState } from "../data/admin";
import type { Db } from "../data/queries";
import { menuMayChange, pathsForProject, revalidateContent } from "../revalidate";
import { configFromEnv, unauthorized, verifyAdmin } from "./auth";
import { ID_RE } from "./validate";

export interface AdminContext {
	env: CloudflareEnv;
	db: Db;
	email: string;
}

const NO_STORE = { "cache-control": "no-store" };

export function json(data: unknown, status = 200): Response {
	return Response.json(data, { status, headers: NO_STORE });
}

export function fail(error: string, status: number, errors?: Record<string, string>): Response {
	return json(errors ? { error, errors } : { error }, status);
}

/** Auth first; a Response means stop and return it. */
export async function adminContext(request: Request): Promise<AdminContext | Response> {
	const { env } = await getCloudflareContext({ async: true });
	const result = await verifyAdmin(request, configFromEnv(env));
	if (!result.ok) return unauthorized(result);
	if (!env.DB) return fail("Database isn't configured.", 503);
	return { env, db: env.DB as unknown as Db, email: result.email };
}

/** Parses a JSON body of at most `max` bytes; a Response means it was rejected. */
export async function readJson(request: Request, max = 100_000): Promise<unknown | Response> {
	const body = await readJsonBody(request, max);
	return body.ok ? body.value : fail(body.error, body.status);
}

export function errorResponse(err: unknown): Response {
	if (err instanceof Error && err.message.includes("Photo has expired")) return fail("That upload expired. Please upload the file again.", 409);
	if (err instanceof ConflictError) return fail(err.message, 409);
	if (err instanceof ValidationError) {
		// One problem: say it plainly (some callers have no field to show it next to).
		const messages = Object.values(err.errors);
		return fail(messages.length === 1 ? messages[0] : "Please fix the highlighted fields.", 422, err.errors);
	}
	console.error("admin:", err);
	return fail("Something went wrong. Please try again.", 500);
}

export async function idParam(params: Promise<{ id: string }>): Promise<string | null> {
	const { id } = await params;
	return ID_RE.test(id) ? id : null;
}

/** The D1 change is committed. A failed cleanup stays queued for the Worker cron. */
export async function flushPhotoCleanup(ctx: AdminContext): Promise<void> {
	try {
		await drainMediaCleanup(ctx.db, ctx.env);
	} catch (err) {
		console.error("Media cleanup pending", err);
	}
}

/**
 * Re-renders the public pages a change touched: every page the project shows on
 * before and after the change, if it was or is published. A draft touches only
 * its review link pages (they show its title and cover before it's published).
 */
export function publishChange(before: PublishState | null, after: PublishState | null): string[] {
	// The menu lists categories with published work and is on every page.
	if (menuMayChange(before, after)) return publishEverything();
	const states = [before, after].filter((s): s is PublishState => !!s);
	const linkPages = states.flatMap((s) => s.reviewCodes.map((c) => `/review/${c}`));
	const published = states.filter((s) => s.published);
	const paths = [...published.flatMap((s) => pathsForProject(s, s.relatedTo)), ...linkPages];
	return paths.length === 0 ? [] : revalidateContent(paths);
}

/** Site-wide changes (project order): re-render everything. */
export function publishEverything(): string[] {
	return revalidateContent(["/"], { layout: true });
}
