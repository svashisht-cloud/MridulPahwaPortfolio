/**
 * Reads a JSON request body of at most `maxBytes`, counting the bytes as they
 * arrive. A missing or false Content-Length can't get a bigger body through,
 * and an oversized body is cut off without being buffered whole.
 */
export type JsonBody = { ok: true; value: unknown } | { ok: false; status: 400 | 413 | 415; error: string };

export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBody> {
	if (!request.headers.get("content-type")?.includes("application/json")) return { ok: false, status: 415, error: "Expected JSON." };
	if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return { ok: false, status: 413, error: "Request too large." };
	if (!request.body) return { ok: false, status: 400, error: "Invalid JSON." };

	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > maxBytes) {
			await reader.cancel();
			return { ok: false, status: 413, error: "Request too large." };
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let at = 0;
	for (const c of chunks) {
		bytes.set(c, at);
		at += c.byteLength;
	}
	try {
		return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
	} catch {
		return { ok: false, status: 400, error: "Invalid JSON." };
	}
}
