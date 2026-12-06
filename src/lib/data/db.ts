/**
 * The app database (`DB` binding). `getCloudflareContext({ async: true })`
 * works in the Worker, in `next dev`, and during `next build`, where wrangler
 * provides the binding (local D1 in .wrangler/state unless the binding is remote).
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Db } from "./queries";

export async function getDb(): Promise<Db> {
	const { env } = await getCloudflareContext({ async: true });
	if (!env.DB) throw new Error("D1 binding `DB` is missing: check wrangler.jsonc and run `npm run db:migrate:local`.");
	return env.DB as unknown as Db;
}
