"use client";

import { useEffect, useState } from "react";
import { imageUrl } from "@/lib/images";
import type { Media } from "@/lib/types";
import { api } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { useReorder } from "./useReorder";

interface Props {
	projectId: string;
	media: Media[];
	coverId: string | null;
	onChange: (media: Media[]) => void;
	onSetCover: (id: string) => void;
	onError: (message: string) => void;
}

const HERO_SLOTS = ["left", "middle", "right"];

/**
 * The project's photos and videos: drag (or arrow buttons) to reorder, cover,
 * home hero, alt text, full width, delete.
 */
export function MediaGrid({ projectId, media, coverId, onChange, onSetCover, onError }: Props) {
	const [deleting, setDeleting] = useState<Media | null>(null);
	const [busy, setBusy] = useState(false);
	// The home hero spans projects, so it's loaded on its own.
	const [hero, setHero] = useState<{ ids: string[]; max: number } | null>(null);

	useEffect(() => {
		api<{ ids: string[]; max: number }>("/hero")
			.then(setHero)
			.catch(() => setHero(null));
	}, []);

	const toggleHero = async (id: string) => {
		if (!hero) return;
		const on = hero.ids.includes(id);
		if (!on && hero.ids.length >= hero.max) {
			onError(`The home hero shows ${hero.max} photos. Remove one first (from this or another project).`);
			return;
		}
		const ids = on ? hero.ids.filter((x) => x !== id) : [...hero.ids, id];
		const previous = hero;
		setHero({ ...hero, ids });
		try {
			const res = await api<{ ids: string[] }>("/hero", { method: "PUT", body: { ids } });
			setHero({ ...hero, ids: res.ids });
		} catch (err) {
			setHero(previous);
			onError(err instanceof Error ? err.message : "Couldn't update the home hero.");
		}
	};
	const firstImageId = media.find((m) => m.kind === "image")?.id ?? null;
	const effectiveCover = coverId && media.some((m) => m.id === coverId) ? coverId : firstImageId;

	const { list, itemProps, move } = useReorder(media, async (ids) => {
		const previous = media;
		onChange(ids.map((id) => media.find((m) => m.id === id)!));
		try {
			await api(`/projects/${projectId}/media/reorder`, { method: "POST", body: { ids } });
		} catch (err) {
			onChange(previous);
			onError(err instanceof Error ? err.message : "Couldn't save the order.");
		}
	});

	const patch = async (id: string, body: { alt?: string | null; layout?: "auto" | "full"; title?: string | null }) => {
		try {
			const { media: updated } = await api<{ media: Media }>(`/media/${id}`, { method: "PATCH", body });
			onChange(media.map((m) => (m.id === id ? updated : m)));
		} catch (err) {
			onError(err instanceof Error ? err.message : "Couldn't save.");
		}
	};

	const remove = async () => {
		if (!deleting) return;
		setBusy(true);
		try {
			await api(`/media/${deleting.id}`, { method: "DELETE" });
			onChange(media.filter((m) => m.id !== deleting.id));
			setDeleting(null);
		} catch (err) {
			onError(err instanceof Error ? err.message : "Couldn't delete.");
		} finally {
			setBusy(false);
		}
	};

	if (media.length === 0) return <p className="admin-empty">No photos or videos yet. Drop photos or paste a video link above.</p>;

	return (
		<>
			<p className="admin-hint">Drag to reorder (or use the arrows). The order here is the order on the project page.</p>
			<ol className="admin-media-grid">
				{list.map((m, i) => (
					<li key={m.id} className="admin-media-item" {...itemProps(m.id)}>
						<div className="admin-media-thumb">
							{m.kind === "image" ? (
								<img src={imageUrl(m.r2Key, 1200)} width={m.width} height={m.height} alt={m.alt ?? ""} loading="lazy" draggable={false} />
							) : (
								<img
									src={`https://i.ytimg.com/vi/${m.youtubeId}/hqdefault.jpg`}
									width={480}
									height={360}
									alt={m.title ?? "YouTube video"}
									loading="lazy"
									draggable={false}
								/>
							)}
							{m.id === effectiveCover && <span className="admin-badge admin-badge-cover">Cover</span>}
							{m.kind === "youtube" && <span className="admin-badge">Video</span>}
							{hero?.ids.includes(m.id) && (
								<span className="admin-badge admin-badge-hero">Home hero · {HERO_SLOTS[hero.ids.indexOf(m.id)] ?? ""}</span>
							)}
						</div>
						<div className="admin-media-controls">
							<div className="admin-row">
								<button type="button" className="admin-icon-btn" onClick={() => move(m.id, -1)} disabled={i === 0} aria-label="Move earlier">
									←
								</button>
								<button
									type="button"
									className="admin-icon-btn"
									onClick={() => move(m.id, 1)}
									disabled={i === list.length - 1}
									aria-label="Move later"
								>
									→
								</button>
								{m.kind === "image" && m.id !== effectiveCover && (
									<button type="button" className="admin-link" onClick={() => onSetCover(m.id)}>
										Make cover
									</button>
								)}
								<button type="button" className="admin-link admin-link-danger" onClick={() => setDeleting(m)}>
									Delete
								</button>
							</div>
							{m.kind === "youtube" && (
								<label className="admin-field admin-field-compact">
									<span>Title</span>
									<input
										type="text"
										defaultValue={m.title ?? ""}
										maxLength={200}
										placeholder="What the video is"
										onBlur={(e) => {
											const title = e.target.value.trim() || null;
											if (title !== m.title) void patch(m.id, { title });
										}}
									/>
								</label>
							)}
							{m.kind === "image" && (
								<>
									<label className="admin-field admin-field-compact">
										<span>Alt text</span>
										<input
											type="text"
											defaultValue={m.alt ?? ""}
											maxLength={500}
											placeholder="Describe the photo"
											onBlur={(e) => {
												const alt = e.target.value.trim() || null;
												if (alt !== m.alt) void patch(m.id, { alt });
											}}
										/>
									</label>
									{hero && (
										<label className="admin-check">
											<input type="checkbox" checked={hero.ids.includes(m.id)} onChange={() => void toggleHero(m.id)} />
											Use in home hero (order them in the Home hero tab)
										</label>
									)}
									<label className="admin-check">
										<input
											type="checkbox"
											checked={m.layout === "full"}
											onChange={(e) => void patch(m.id, { layout: e.target.checked ? "full" : "auto" })}
										/>
										Full width (never paired)
									</label>
								</>
							)}
						</div>
					</li>
				))}
			</ol>
			<ConfirmDialog
				open={!!deleting}
				title="Delete this item?"
				message={
					deleting?.kind === "image"
						? "The photo and its original are removed for good."
						: "The video is removed from this project (it stays on YouTube)."
				}
				busy={busy}
				onConfirm={remove}
				onCancel={() => setDeleting(null)}
			/>
		</>
	);
}
