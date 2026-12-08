/**
 * Writes db/seed.sql from the sample data. Run through `npm run db:seed:local`,
 * which then applies it with `wrangler d1 execute DB --local --file db/seed.sql`.
 * Needs Node 22.18+ (built-in TypeScript).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { buildSeedSql } from "../src/lib/data/seed-sql.ts";
import { SAMPLE_CATEGORIES, SAMPLE_HERO, SAMPLE_PROJECTS, SAMPLE_REVIEWS, SAMPLE_SETTINGS } from "../src/lib/sample-data.ts";

const sql = buildSeedSql({ categories: SAMPLE_CATEGORIES, projects: SAMPLE_PROJECTS, settings: SAMPLE_SETTINGS, hero: SAMPLE_HERO, reviews: SAMPLE_REVIEWS });
mkdirSync("db", { recursive: true });
writeFileSync("db/seed.sql", sql);
console.log(`db/seed.sql: ${SAMPLE_CATEGORIES.length} categories, ${SAMPLE_PROJECTS.length} projects, ${SAMPLE_PROJECTS.reduce((n, p) => n + p.media.length, 0)} media`);
