import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * Page cache: every page is rendered once (at build, or on the first request
 * after a revalidation) and then served from R2. See docs/architecture.md,
 * "Rendering and caching", and https://opennext.js.org/cloudflare/caching.
 *
 * - incrementalCache (R2, `NEXT_INC_CACHE_R2_BUCKET`): the rendered pages.
 * - tagCache (D1, `NEXT_TAG_CACHE_D1`): when each path was last revalidated,
 *   so `revalidatePath()` works. One small read per cache hit.
 * - No queue: only on-demand revalidation is used (no time-based ISR).
 * - enableCacheInterception: cached pages are served without booting the Next server.
 */
export default defineCloudflareConfig({
	incrementalCache: r2IncrementalCache,
	tagCache: d1NextTagCache,
	enableCacheInterception: true,
});
