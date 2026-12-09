/**
 * Worker entry. In front of OpenNext's generated worker it:
 *   0. redirects www.<domain> to <domain>,
 *   1. checks the admin login (Access JWT) for /admin* and /api/admin*,
 *   2. streams admin photo uploads (PUT /api/admin/upload) into R2,
 *   3. serves stored photos (GET /media/<width>/<key>) from R2,
 * so uploads and photos never boot Next. Everything else goes to OpenNext.
 *
 * With `D1_QUERY_LOG=1` (.dev.vars only, never in production) it also counts
 * D1 calls per request and logs one line when the response finishes:
 *
 *   [d1] GET /work/late-summer-light app=1 (3 stmts) tags=1 (1 stmts)
 *
 * `app` is the content database (DB); `tags` is OpenNext's tag cache
 * (NEXT_TAG_CACHE_D1). Counts are round trips: a batch is one round trip.
 */
// The file exists only after `opennextjs-cloudflare build`.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import openNextWorker from "./.open-next/worker.js";
import { configFromEnv, isAdminPath, unauthorized, verifyAdmin } from "./src/lib/admin/auth";
import { adminProjectExists } from "./src/lib/data/admin";
import type { Db } from "./src/lib/data/queries";
import { finishUpload, beginUpload, drainMediaCleanup } from "./src/lib/media/cleanup";
import { serveMedia } from "./src/lib/media/serve";
import { handleUpload } from "./src/lib/media/upload";

type Counter = { trips: number; stmts: number };

/** Proxy -> real statement, so batch() gets D1's own objects back. */
const unwrap = new WeakMap<object, D1PreparedStatement>();

function countD1(db: D1Database, c: Counter): D1Database {
	const wrapStmt = (stmt: D1PreparedStatement): D1PreparedStatement => {
		const proxy = new Proxy(stmt, {
			get(target, prop) {
				const value = Reflect.get(target, prop);
				if (typeof value !== "function") return value;
				if (prop === "bind") return (...args: unknown[]) => wrapStmt(value.apply(target, args));
				if (prop === "first" || prop === "all" || prop === "run" || prop === "raw") {
					return (...args: unknown[]) => {
						c.trips++;
						c.stmts++;
						return value.apply(target, args);
					};
				}
				return value.bind(target);
			},
		});
		unwrap.set(proxy, stmt);
		return proxy;
	};

	return new Proxy(db, {
		get(target, prop) {
			const value = Reflect.get(target, prop);
			if (typeof value !== "function") return value;
			if (prop === "prepare") return (sql: string) => wrapStmt(value.call(target, sql));
			if (prop === "batch") {
				return (stmts: D1PreparedStatement[]) => {
					c.trips++;
					c.stmts += stmts.length;
					return value.call(target, stmts.map((s) => unwrap.get(s) ?? s));
				};
			}
			if (prop === "exec") {
				return (sql: string) => {
					c.trips++;
					c.stmts++;
					return value.call(target, sql);
				};
			}
			return value.bind(target);
		},
	});
}

/** `/%61dmin` must not slip past the admin check. */
function decodedPath(pathname: string): string {
	try {
		return decodeURIComponent(pathname);
	} catch {
		return pathname;
	}
}

const worker = {
	async scheduled(_event: ScheduledController, env: CloudflareEnv) {
		await drainMediaCleanup(env.DB as unknown as Db, env);
	},
	async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);

		// One address: www.<domain> -> <domain>, path and query kept.
		if (url.hostname.startsWith("www.")) {
			url.hostname = url.hostname.slice(4);
			return Response.redirect(url.toString(), 301);
		}

		if (url.pathname.startsWith("/media/")) return serveMedia(request, env.MEDIA_BUCKET, url.pathname);

		const path = decodedPath(url.pathname);
		if (isAdminPath(path)) {
			const admin = await verifyAdmin(request, configFromEnv(env));
			if (!admin.ok) return unauthorized(admin);
			// Never let an upload reach Next, which would buffer up to 100 MB in memory.
			if (/^\/api\/admin\/upload\/*$/i.test(path)) {
				return handleUpload(request, {
					beginUpload: (key) => beginUpload(env.DB as unknown as Db, key),
					finishUpload: (key) => finishUpload(env.DB as unknown as Db, key),
					media: env.MEDIA_BUCKET,
					originals: env.ORIGINALS_BUCKET,
					projectExists: (id) => adminProjectExists(env.DB as unknown as Db, id),
					stream: true,
				});
			}
		}

		if (env.D1_QUERY_LOG !== "1") return openNextWorker.fetch(request, env, ctx);

		const app: Counter = { trips: 0, stmts: 0 };
		const tags: Counter = { trips: 0, stmts: 0 };
		const counted = {
			...env,
			DB: countD1(env.DB, app),
			NEXT_TAG_CACHE_D1: env.NEXT_TAG_CACHE_D1 && countD1(env.NEXT_TAG_CACHE_D1, tags),
		};
		const log = () =>
			console.log(
				`[d1] ${request.method} ${url.pathname} app=${app.trips} (${app.stmts} stmts) tags=${tags.trips} (${tags.stmts} stmts)`,
			);

		const response: Response = await openNextWorker.fetch(request, counted, ctx);
		if (!response.body) {
			log();
			return response;
		}
		// Rendering streams, so count until the body has been fully sent.
		const body = response.body.pipeThrough(new TransformStream({ flush: log }));
		return new Response(body, response);
	},
};

export default worker;
