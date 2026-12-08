/**
 * Test helper: an in-memory SQLite (Node's built-in `node:sqlite`) behind the
 * same `Db` interface as D1, with the real migrations and seed applied. Lets
 * the tests run the production SQL without wrangler. Never imported by the app.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { SAMPLE_CATEGORIES, SAMPLE_HERO, SAMPLE_PROJECTS, SAMPLE_REVIEWS, SAMPLE_SETTINGS } from "../sample-data";
import type { Db, Stmt } from "./queries";
import { buildSeedSql } from "./seed-sql";

export interface TestDb extends Db {
	sqlite: DatabaseSync;
	/** Round trips so far (a batch is one). */
	trips: number;
}

const plain = <T>(rows: unknown[]) => rows.map((r) => ({ ...(r as object) })) as T[];

export function createTestDb({ seed = true } = {}): TestDb {
	const sqlite = new DatabaseSync(":memory:");
	sqlite.exec("PRAGMA foreign_keys = ON;");
	const dir = join(process.cwd(), "migrations");
	for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
		sqlite.exec(readFileSync(join(dir, f), "utf8"));
	}
	if (seed) {
		sqlite.exec(buildSeedSql({ categories: SAMPLE_CATEGORIES, projects: SAMPLE_PROJECTS, settings: SAMPLE_SETTINGS, hero: SAMPLE_HERO, reviews: SAMPLE_REVIEWS }));
	}

	const db: TestDb = {
		sqlite,
		trips: 0,
		prepare: (sql) => stmt(sql, []),
		async batch<T>(stmts: Stmt[]): Promise<{ results: T[] }[]> {
			db.trips++;
			return stmts.map((s) => ({ results: (s as InternalStmt).run<T>() }));
		},
	};

	type InternalStmt = Stmt & { run<T>(): T[] };
	function stmt(sql: string, params: unknown[]): InternalStmt {
		const run = <T>() => plain<T>(sqlite.prepare(sql).all(...(params as SQLInputValue[])));
		return {
			run,
			bind: (...values) => stmt(sql, values),
			async all<T>() {
				db.trips++;
				return { results: run<T>() };
			},
			async first<T>() {
				db.trips++;
				return (run<T>()[0] ?? null) as T | null;
			},
		};
	}
	return db;
}
