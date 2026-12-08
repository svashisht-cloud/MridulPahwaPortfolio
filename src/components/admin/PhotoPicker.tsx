"use client";

import { useEffect, useRef, useState } from "react";
import type { AdminPhoto } from "@/lib/data/admin";
import { imageUrl } from "@/lib/images";
import type { ImageMedia } from "@/lib/types";
import { api } from "./api";

/**
 * Pick any uploaded photo (newest first, 60 at a time) in a <dialog>. Photos
 * from draft projects can be picked but only show on the site once published.
 * With `categoryId` it starts on that portfolio's photos, with a switch to all.
 */
export function PhotoPicker({
	open,
	title = "Choose a photo",
	categoryId,
	onPick,
	onClose,
}: {
	open: boolean;
	title?: string;
	categoryId?: string | null;
	onPick: (m: ImageMedia, photo: AdminPhoto) => void;
	onClose: () => void;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	const [photos, setPhotos] = useState<AdminPhoto[]>([]);
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [onlyCategory, setOnlyCategory] = useState(true);
	const filter = categoryId && onlyCategory ? categoryId : null;

	const load = async (offset: number, only: string | null = filter) => {
		setLoading(true);
		setError(null);
		try {
			const r = await api<{ photos: AdminPhoto[]; hasMore: boolean }>(
				`/photos?offset=${offset}${only ? `&category=${encodeURIComponent(only)}` : ""}`,
			);
			setPhotos((p) => (offset === 0 ? r.photos : [...p, ...r.photos]));
			setHasMore(r.hasMore);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Couldn't load photos.");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		const d = ref.current;
		if (!d) return;
		if (open && !d.open) {
			d.showModal();
			setOnlyCategory(true);
			void load(0, categoryId ?? null);
		}
		if (!open && d.open) d.close();
		// Only opening and closing should (re)load; categoryId is read at that moment.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	return (
		<dialog
			ref={ref}
			className="admin-dialog admin-picker"
			onCancel={(e) => {
				e.preventDefault();
				onClose();
			}}
		>
			<div className="admin-row admin-picker-head">
				<h2>{title}</h2>
				{categoryId && (
					<div className="admin-segmented" role="radiogroup" aria-label="Which photos">
						{[
							{ v: true, label: "This portfolio" },
							{ v: false, label: "All photos" },
						].map((o) => (
							<label key={o.label}>
								<input
									type="radio"
									name="picker-scope"
									checked={onlyCategory === o.v}
									onChange={() => {
										setOnlyCategory(o.v);
										setPhotos([]);
										void load(0, o.v ? categoryId : null);
									}}
								/>
								<span>{o.label}</span>
							</label>
						))}
					</div>
				)}
				<button type="button" className="admin-link" onClick={onClose}>
					Close
				</button>
			</div>
			{error && (
				<p className="admin-message" data-kind="error">
					{error}
				</p>
			)}
			<ul className="admin-picker-grid">
				{photos.map((photo) => {
					const { media, projectTitle, published } = photo;
					return (
					<li key={media.id}>
						<button type="button" onClick={() => onPick(media, photo)} title={projectTitle}>
							<img src={imageUrl(media.r2Key, 1200)} width={media.width} height={media.height} alt={media.alt ?? ""} loading="lazy" />
							<span>
								{projectTitle}
								{!published && <em> · draft</em>}
							</span>
						</button>
					</li>
					);
				})}
			</ul>
			{loading && <p className="admin-loading">Loading…</p>}
			{!loading && photos.length === 0 && !error && <p className="admin-empty">No photos yet. Upload some to a project first.</p>}
			{hasMore && !loading && (
				<button type="button" className="admin-btn" onClick={() => load(photos.length)}>
					Load more
				</button>
			)}
		</dialog>
	);
}
