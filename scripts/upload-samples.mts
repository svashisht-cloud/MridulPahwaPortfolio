/**
 * Copies the sample web copies (sample-media/<1200|2560>/<file>) into the media
 * bucket at <width>/<r2_key>, the same layout real uploads use. Samples have no
 * originals. Idempotent (overwrites).
 *
 *   npm run media:samples:local              local R2 (.wrangler/state)
 *   npm run media:samples:local -- --remote  the real bucket
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { IMAGE_WIDTHS } from "../src/lib/images.ts";
import { SAMPLE_PROJECTS } from "../src/lib/sample-data.ts";
import { MRIDUL_PHOTO } from "../src/lib/site-config.ts";

const BUCKET = "mridul-portfolio-media";
const remote = process.argv.includes("--remote");

const entries: { key: string; file: string }[] = [];
const missing: string[] = [];
// Sample project photos, plus the site's own photos (not tied to a project).
const keys = [
	...SAMPLE_PROJECTS.flatMap((p) => p.media.flatMap((m) => (m.kind === "image" ? [m.r2Key] : []))),
	MRIDUL_PHOTO.r2Key,
];
for (const key of keys) {
	for (const w of IMAGE_WIDTHS) {
		const file = resolve("sample-media", String(w), basename(key));
		if (existsSync(file)) entries.push({ key: `${w}/${key}`, file });
		else missing.push(file);
	}
}
if (missing.length) {
	console.error(`Missing ${missing.length} files (run scripts/prepare-samples.sh first), e.g. ${missing[0]}`);
	process.exit(1);
}

mkdirSync("db", { recursive: true });
writeFileSync("db/sample-media.json", JSON.stringify(entries, null, "\t"));
console.log(`Uploading ${entries.length} files to ${remote ? "REMOTE" : "local"} ${BUCKET}…`);
execFileSync(
	"npx",
	["wrangler", "r2", "bulk", "put", BUCKET, "--filename", "db/sample-media.json", "--ct", "image/jpeg", remote ? "--remote" : "--local"],
	{ stdio: "inherit" },
);
