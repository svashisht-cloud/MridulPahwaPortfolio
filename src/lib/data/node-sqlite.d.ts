/**
 * Minimal types for Node's built-in `node:sqlite`, used only by the test
 * helper (sqlite-test-db.ts). The installed @types/node (20.x) predates it;
 * delete this file if @types/node is ever raised to 22.13+.
 */
declare module "node:sqlite" {
	export type SQLInputValue = null | number | bigint | string | Uint8Array;
	export class StatementSync {
		all(...params: SQLInputValue[]): unknown[];
		get(...params: SQLInputValue[]): unknown;
	}
	export class DatabaseSync {
		constructor(path: string);
		exec(sql: string): void;
		prepare(sql: string): StatementSync;
		close(): void;
	}
}
