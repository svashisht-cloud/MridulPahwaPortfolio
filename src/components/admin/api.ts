/** Browser-side calls to /api/admin/*. Errors become `ApiError` with the server's message. */

export class ApiError extends Error {
	constructor(
		message: string,
		public status: number,
		public errors: Record<string, string> = {},
	) {
		super(message);
	}
}

async function parse<T>(res: Response): Promise<T> {
	const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string> };
	if (!res.ok) {
		const message =
			res.status === 401 ? "You're signed out. Reload the page to sign in again." : (data.error ?? `Request failed (${res.status}).`);
		throw new ApiError(message, res.status, data.errors);
	}
	return data as T;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
	const res = await fetch(`/api/admin${path}`, {
		method: init.method ?? "GET",
		headers: init.body === undefined ? undefined : { "content-type": "application/json" },
		body: init.body === undefined ? undefined : JSON.stringify(init.body),
		cache: "no-store",
	});
	return parse<T>(res);
}

/** PUT one file with upload progress (fetch can't report upload progress). */
export function putFile(
	query: Record<string, string>,
	blob: Blob,
	contentType: string,
	filename: string,
	onProgress: (loaded: number) => void,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", `/api/admin/upload?${new URLSearchParams(query)}`);
		xhr.setRequestHeader("content-type", contentType);
		xhr.setRequestHeader("x-filename", encodeURIComponent(filename));
		xhr.upload.onprogress = (e) => onProgress(e.loaded);
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) return resolve();
			let message = `Upload failed (${xhr.status}).`;
			try {
				message = (JSON.parse(xhr.responseText) as { error?: string }).error ?? message;
			} catch {
				// keep the status message
			}
			if (xhr.status === 401) message = "You're signed out. Reload the page to sign in again.";
			reject(new ApiError(message, xhr.status));
		};
		xhr.onerror = () => reject(new ApiError("Network error during upload.", 0));
		xhr.send(blob);
	});
}
