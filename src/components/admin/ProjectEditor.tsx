"use client";

import { useCallback, useEffect, useState } from "react";
import { slugify } from "@/lib/admin/validate";
import type { Category, Credit, Media, ProjectWithMedia } from "@/lib/types";
import { ApiError, api } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaGrid } from "./MediaGrid";
import { Uploader } from "./Uploader";
import { VideoAdder } from "./VideoAdder";

interface Form {
	title: string;
	slug: string;
	description: string;
	categoryId: string;
	client: string;
	shootDate: string;
	credits: Credit[];
}

const toForm = (p: ProjectWithMedia): Form => ({
	title: p.title,
	slug: p.slug,
	description: p.description ?? "",
	categoryId: p.categoryId ?? "",
	client: p.client ?? "",
	shootDate: p.shootDate ?? "",
	credits: p.credits,
});

const NEW_CATEGORY = "__new__";

export function ProjectEditor({ id, onBack }: { id: string; onBack: () => void }) {
	const [project, setProject] = useState<ProjectWithMedia | null>(null);
	const [categories, setCategories] = useState<Category[]>([]);
	const [form, setForm] = useState<Form | null>(null);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const [saving, setSaving] = useState(false);
	const [newCategory, setNewCategory] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		api<{ project: ProjectWithMedia; categories: Category[] }>(`/projects/${id}`)
			.then((r) => {
				if (cancelled) return;
				setProject(r.project);
				setForm(toForm(r.project));
				setCategories(r.categories);
			})
			.catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : "Couldn't load the project."));
		return () => {
			cancelled = true;
		};
	}, [id]);

	const showError = useCallback((text: string) => setMessage({ kind: "error", text }), []);

	/** `resetForm`: after saving the details form. Other actions keep any unsaved edits. */
	const patchProject = async (body: Record<string, unknown>, okText: string, resetForm = false) => {
		setSaving(true);
		setMessage(null);
		setErrors({});
		try {
			const r = await api<{ project: ProjectWithMedia }>(`/projects/${id}`, { method: "PATCH", body });
			setProject(r.project);
			if (resetForm) setForm(toForm(r.project));
			setMessage({ kind: "ok", text: okText });
			return true;
		} catch (err) {
			if (err instanceof ApiError) setErrors(err.errors);
			showError(err instanceof Error ? err.message : "Couldn't save.");
			return false;
		} finally {
			setSaving(false);
		}
	};

	if (loadError) {
		return (
			<div className="admin-panel">
				<p className="admin-message" data-kind="error">
					{loadError}
				</p>
				<button type="button" className="admin-btn" onClick={onBack}>
					Back to projects
				</button>
			</div>
		);
	}
	if (!project || !form) return <p className="admin-loading">Loading…</p>;

	const published = project.status === "published";
	const dirty = JSON.stringify(form) !== JSON.stringify(toForm(project));
	const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });

	const save = () =>
		patchProject(
			{
				title: form.title,
				slug: form.slug,
				description: form.description,
				categoryId: form.categoryId || null,
				client: form.client,
				shootDate: form.shootDate || null,
				credits: form.credits,
			},
			published ? "Saved. The live pages update on their next visit." : "Saved.",
			true,
		);

	const addCategory = async () => {
		if (!newCategory?.trim()) return;
		try {
			const { category } = await api<{ category: Category }>("/categories", { method: "POST", body: { name: newCategory } });
			setCategories([...categories, category]);
			set({ categoryId: category.id });
			setNewCategory(null);
		} catch (err) {
			showError(err instanceof Error ? err.message : "Couldn't add the category.");
		}
	};

	const deleteProject = async () => {
		setSaving(true);
		try {
			await api(`/projects/${id}`, { method: "DELETE" });
			onBack();
		} catch (err) {
			showError(err instanceof Error ? err.message : "Couldn't delete.");
			setSaving(false);
			setConfirmDelete(false);
		}
	};

	const onMediaChange = (media: Media[]) => setProject((p) => (p ? { ...p, media } : p));
	const onUploaded = (m: Media) => setProject((p) => (p ? { ...p, media: [...p.media, m] } : p));
	const hasPhotos = project.media.some((m) => m.kind === "image");

	return (
		<div className="admin-editor">
			<div className="admin-editor-head">
				<button type="button" className="admin-link" onClick={onBack}>
					← All projects
				</button>
				<h1>{project.title}</h1>
				<span className="admin-status" data-status={project.status}>
					{published ? "Published" : "Draft"}
				</span>
				{published && (
					<a className="admin-link" href={`/work/${project.slug}`} target="_blank" rel="noreferrer">
						View live ↗
					</a>
				)}
			</div>

			{message && (
				<p className="admin-message" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
					{message.text}
				</p>
			)}

			<section className="admin-panel">
				<h2>Publishing</h2>
				<div className="admin-row">
					<button
						type="button"
						className={published ? "admin-btn" : "admin-btn admin-btn-primary"}
						disabled={saving || dirty || (!published && !hasPhotos)}
						onClick={() =>
							patchProject(
								{ status: published ? "draft" : "published" },
								published ? "Unpublished: it's hidden from the site now." : "Published: it's live within seconds.",
							)
						}
					>
						{published ? "Unpublish" : "Publish"}
					</button>
					<label className="admin-check">
						<input
							type="checkbox"
							checked={project.featured}
							disabled={saving}
							onChange={(e) => patchProject({ featured: e.target.checked }, e.target.checked ? "Added to the home page." : "Removed from the home page.")}
						/>
						Show on the home page
					</label>
				</div>
				{dirty && <p className="admin-hint">Save your changes before publishing.</p>}
				{!published && !hasPhotos && <p className="admin-hint">Add at least one photo before publishing.</p>}
			</section>

			<section className="admin-panel">
				<h2>Details</h2>
				<form
					className="admin-form"
					onSubmit={(e) => {
						e.preventDefault();
						void save();
					}}
				>
					<label className="admin-field">
						<span>Title</span>
						<input type="text" value={form.title} maxLength={200} required onChange={(e) => set({ title: e.target.value })} />
						{errors.title && <em>{errors.title}</em>}
					</label>
					<label className="admin-field">
						<span>Web address</span>
						<div className="admin-row">
							<code>/work/</code>
							<input type="text" value={form.slug} maxLength={80} required onChange={(e) => set({ slug: e.target.value })} />
							<button type="button" className="admin-link" onClick={() => set({ slug: slugify(form.title) })}>
								Make from title
							</button>
						</div>
						{published && form.slug !== project.slug && (
							<em className="admin-warn">Changing the address of a live project breaks links already shared.</em>
						)}
						{errors.slug && <em>{errors.slug}</em>}
					</label>
					<label className="admin-field">
						<span>Description</span>
						<textarea rows={4} value={form.description} maxLength={5000} onChange={(e) => set({ description: e.target.value })} />
					</label>
					<div className="admin-field">
						<span>Category</span>
						<div className="admin-row">
							<select
								value={newCategory !== null ? NEW_CATEGORY : form.categoryId}
								onChange={(e) => {
									if (e.target.value === NEW_CATEGORY) setNewCategory("");
									else {
										setNewCategory(null);
										set({ categoryId: e.target.value });
									}
								}}
							>
								<option value="">No category</option>
								{categories.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
								<option value={NEW_CATEGORY}>New category…</option>
							</select>
							{newCategory !== null && (
								<>
									<input
										type="text"
										placeholder="Category name"
										value={newCategory}
										maxLength={80}
										autoFocus
										onChange={(e) => setNewCategory(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												void addCategory();
											}
										}}
									/>
									<button type="button" className="admin-btn" onClick={addCategory}>
										Add
									</button>
								</>
							)}
						</div>
						{errors.categoryId && <em>{errors.categoryId}</em>}
					</div>
					<div className="admin-grid-2">
						<label className="admin-field">
							<span>Client</span>
							<input type="text" value={form.client} maxLength={200} onChange={(e) => set({ client: e.target.value })} />
						</label>
						<label className="admin-field">
							<span>Shoot date</span>
							<input type="date" value={form.shootDate} onChange={(e) => set({ shootDate: e.target.value })} />
							{errors.shootDate && <em>{errors.shootDate}</em>}
						</label>
					</div>
					<fieldset className="admin-field">
						<legend>Credits and links</legend>
						{form.credits.map((c, i) => (
							<div className="admin-row" key={i}>
								<input
									type="text"
									placeholder="Label (e.g. Styling: Asha)"
									value={c.label}
									maxLength={120}
									onChange={(e) => set({ credits: form.credits.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
								/>
								<input
									type="url"
									placeholder="https://"
									value={c.url}
									maxLength={500}
									onChange={(e) => set({ credits: form.credits.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })}
								/>
								<button
									type="button"
									className="admin-link admin-link-danger"
									onClick={() => set({ credits: form.credits.filter((_, j) => j !== i) })}
								>
									Remove
								</button>
								{(errors[`credits.${i}.label`] || errors[`credits.${i}.url`]) && (
									<em>{errors[`credits.${i}.label`] ?? errors[`credits.${i}.url`]}</em>
								)}
							</div>
						))}
						<button type="button" className="admin-link" onClick={() => set({ credits: [...form.credits, { label: "", url: "" }] })}>
							+ Add a credit
						</button>
					</fieldset>
					<div className="admin-row">
						<button type="submit" className="admin-btn admin-btn-primary" disabled={saving || !dirty}>
							{saving ? "Saving…" : "Save changes"}
						</button>
						{dirty && (
							<button type="button" className="admin-link" onClick={() => setForm(toForm(project))}>
								Discard changes
							</button>
						)}
					</div>
				</form>
			</section>

			<section className="admin-panel">
				<h2>Photos and videos</h2>
				<Uploader projectId={project.id} onUploaded={onUploaded} />
				<VideoAdder projectId={project.id} onAdded={onUploaded} />
				<MediaGrid
					projectId={project.id}
					media={project.media}
					coverId={project.coverMediaId}
					onChange={onMediaChange}
					onSetCover={(mediaId) => patchProject({ coverMediaId: mediaId }, "Cover updated.")}
					onError={showError}
				/>
			</section>

			<section className="admin-panel admin-danger-zone">
				<h2>Delete project</h2>
				<p className="admin-hint">Removes the project, all its photos and their originals. This can&apos;t be undone.</p>
				<button type="button" className="admin-btn admin-btn-danger" onClick={() => setConfirmDelete(true)}>
					Delete project
				</button>
			</section>

			<ConfirmDialog
				open={confirmDelete}
				title={`Delete “${project.title}”?`}
				message="The project, its photos and their originals are removed for good."
				confirmLabel="Delete project"
				busy={saving}
				onConfirm={deleteProject}
				onCancel={() => setConfirmDelete(false)}
			/>
		</div>
	);
}
