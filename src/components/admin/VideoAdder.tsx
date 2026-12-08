"use client";

import { useState } from "react";
import { parseYouTubeId } from "@/lib/admin/validate";
import type { YouTubeMedia } from "@/lib/types";
import { ApiError, api } from "./api";

/**
 * Adds a YouTube video to a project: paste a link (watch, youtu.be, shorts,
 * live) and optionally a title; YouTube's own title is used otherwise. It goes
 * to the end of the project; drag it into place in the grid below.
 */
export function VideoAdder({ projectId, onAdded }: { projectId: string; onAdded: (m: YouTubeMedia) => void }) {
	const [url, setUrl] = useState("");
	const [title, setTitle] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const id = parseYouTubeId(url);

	const add = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!id) return;
		setBusy(true);
		setError(null);
		try {
			const { media } = await api<{ media: YouTubeMedia }>(`/projects/${projectId}/media`, {
				method: "POST",
				body: { kind: "youtube", url, title: title.trim() || undefined },
			});
			onAdded(media);
			setUrl("");
			setTitle("");
		} catch (err) {
			setError(err instanceof ApiError ? (err.errors.url ?? err.message) : "Couldn't add the video.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<form className="admin-video-adder" onSubmit={add}>
			<div className="admin-video-thumb" aria-hidden="true">
				{id ? <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} width={320} height={180} alt="" /> : <span>▶</span>}
			</div>
			<div className="admin-video-fields">
				<label className="admin-field admin-field-compact">
					<span>Add a YouTube video</span>
					<input
						type="url"
						inputMode="url"
						value={url}
						placeholder="https://www.youtube.com/watch?v=…"
						onChange={(e) => {
							setUrl(e.target.value);
							setError(null);
						}}
					/>
				</label>
				<label className="admin-field admin-field-compact">
					<span>Title (optional, else YouTube&apos;s)</span>
					<input type="text" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
				</label>
				<div className="admin-row">
					<button type="submit" className="admin-btn admin-btn-primary" disabled={busy || !id}>
						{busy ? "Adding…" : "Add video"}
					</button>
					{url && !id && <em className="admin-hint">That doesn&apos;t look like a YouTube video link yet.</em>}
					{error && (
						<em className="admin-video-error" role="alert">
							{error}
						</em>
					)}
				</div>
			</div>
		</form>
	);
}
