import { describe, expect, it } from "vitest";
import { readJsonBody } from "./json-body";

const post = (body: BodyInit, type = "application/json") => new Request("http://x.test/", { method: "POST", headers: { "content-type": type }, body });

describe("readJsonBody", () => {
	it("parses JSON within the limit", async () => {
		expect(await readJsonBody(post('{"a":1}'), 100)).toEqual({ ok: true, value: { a: 1 } });
	});
	it("counts bytes, not characters, and refuses a body over the limit even without Content-Length", async () => {
		const stream = new ReadableStream({
			start(c) {
				c.enqueue(new TextEncoder().encode(`"${"é".repeat(60)}"`)); // 62 characters, 122 bytes
				c.close();
			},
		});
		const req = new Request("http://x.test/", { method: "POST", headers: { "content-type": "application/json" }, body: stream, duplex: "half" } as RequestInit);
		expect(req.headers.get("content-length")).toBeNull();
		expect(await readJsonBody(req, 100)).toMatchObject({ ok: false, status: 413 });
	});
	it("refuses other types and bad JSON", async () => {
		expect(await readJsonBody(post("a=1", "text/plain"), 100)).toMatchObject({ ok: false, status: 415 });
		expect(await readJsonBody(post("{oops"), 100)).toMatchObject({ ok: false, status: 400 });
	});
});
