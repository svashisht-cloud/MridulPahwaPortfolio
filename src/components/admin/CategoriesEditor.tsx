"use client";

import { useEffect, useState } from "react";
import { slugify } from "@/lib/admin/validate";
import type { AdminCategory } from "@/lib/data/admin";
import { imageUrl } from "@/lib/images";
import { ApiError, api } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { PhotoPicker } from "./PhotoPicker";
import { useReorder } from "./useReorder";

type Message = { kind: "ok" | "error"; text: string };

/**
 * The Portfolios tab: every category with its cover, name, web address and
 * description. Covers are picked from the portfolio's photos (or any photo);
 * "Automatic" uses the first published project's cover. Order is the menu's
 * and /portfolios'. A portfolio shows on the site only once a published
 * project is in it.
 */
export function CategoriesEditor() {
	const [items, setItems] = useState<AdminCategory[] | null>(null);
	const [message, setMessage] = useState<Message | null>(null);
	const [name, setName] = useState("");
	const [creating, setCreating] = useState(false);
	const [open, setOpen] = useState<string | null>(null);
	const [pickerFor, setPickerFor] = useState<AdminCategory | null>(null);
	const [deleting, setDeleting] = useState<AdminCategory | null>(null);
	const [busy, setBusy] = useState(false);

	const load = () =>
		api<{ categories: AdminCategory[] }>("/categories")
			.then((r) => setItems(r.categories))
			.catch((err) => setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't load portfolios." }));

	useEffect(() => {
		void load();
	}, []);

	const fail = (err: unknown, fallback: string) => setMessage({ kind: "error", text: err instanceof Error ? err.message : fallback });

	const { list, itemProps, move } = useReorder(items ?? [], async (ids) => {
		const previous = items ?? [];
		setItems(ids.map((id) => previous.find((c) => c.id === id)!));
		try {
			await api("/categories/reorder", { method: "POST", body: { ids } });
			setMessage({ kind: "ok", text: "Order saved. The menu and Portfolios page follow it." });
		} catch (err) {
			setItems(previous);
			fail(err, "Couldn't save the order.");
		}
	});

	const create = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!name.trim()) return;
		setCreating(true);
		try {
			const { category } = await api<{ category: { id: string; name: string } }>("/categories", { method: "POST", body: { name } });
			setName("");
			await load();
			setOpen(category.id);
			setMessage({ kind: "ok", text: `“${category.name}” added. Put a published project in it to show it on the site.` });
		} catch (err) {
			fail(err, "Couldn't add the portfolio.");
		} finally {
			setCreating(false);
		}
	};

	/** Saves a patch; throws ApiError (with field errors) so the form can show them. */
	const save = async (c: AdminCategory, body: Record<string, unknown>, okText: string) => {
		await api(`/categories/${c.id}`, { method: "PATCH", body });
		await load();
		setMessage({ kind: "ok", text: okText });
	};

	const setCover = async (c: AdminCategory, mediaId: string | null) => {
		try {
			await save(c, { coverMediaId: mediaId }, mediaId ? `New cover for “${c.name}”.` : `“${c.name}” uses its first project's cover again.`);
		} catch (err) {
			fail(err, "Couldn't change the cover.");
		}
	};

	const remove = async () => {
		if (!deleting) return;
		setBusy(true);
		try {
			await api(`/categories/${deleting.id}`, { method: "DELETE" });
			setItems((all) => all?.filter((x) => x.id !== deleting.id) ?? null);
			setMessage({ kind: "ok", text: `Deleted “${deleting.name}”. Its projects are kept, without a portfolio.` });
			setDeleting(null);
		} catch (err) {
			fail(err, "Couldn't delete.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="admin-list">
			<div className="admin-list-head">
				<h1>Portfolios</h1>
				<form className="admin-row" onSubmit={create}>
					<input
						type="text"
						placeholder="New portfolio name"
						value={name}
						maxLength={80}
						onChange={(e) => setName(e.target.value)}
						aria-label="New portfolio name"
					/>
					<button type="submit" className="admin-btn admin-btn-primary" disabled={creating || !name.trim()}>
						{creating ? "Adding…" : "New portfolio"}
					</button>
				</form>
			</div>

			{message && (
				<p className="admin-message" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
					{message.text}
				</p>
			)}

			{items === null ? (
				<p className="admin-loading">Loading…</p>
			) : items.length === 0 ? (
				<p className="admin-empty">No portfolios yet. Add the first one above.</p>
			) : (
				<>
					<p className="admin-hint">
						Drag to reorder (or use the arrows): this is the order in the menu and on the Portfolios page. Projects join a portfolio from their
						own page.
					</p>
					<ol className="admin-cats">
						{list.map((c, i) => (
							<li key={c.id} className="admin-cat" {...itemProps(c.id)}>
								<div className="admin-cat-row">
									<span className="admin-drag" aria-hidden="true">
										⋮⋮
									</span>
									<button type="button" className="admin-cat-cover" onClick={() => setPickerFor(c)} title="Change the cover">
										{c.cover ? (
											<img src={imageUrl(c.cover.r2Key, 1200)} width={c.cover.width} height={c.cover.height} alt="" loading="lazy" draggable={false} />
										) : (
											<span>No cover</span>
										)}
										<em>{c.autoCover ? "Automatic" : "Chosen"}</em>
									</button>
									<div className="admin-project-info">
										<button type="button" className="admin-project-title" onClick={() => setOpen(open === c.id ? null : c.id)}>
											{c.name}
										</button>
										<span className="admin-hint">
											/portfolios/{c.slug} · {c.publishedCount} published{c.projectCount > c.publishedCount ? `, ${c.projectCount - c.publishedCount} draft` : ""}
										</span>
									</div>
									<span className="admin-status" data-status={c.publishedCount > 0 ? "published" : "draft"}>
										{c.publishedCount > 0 ? "On the site" : "Hidden (no published work)"}
									</span>
									<div className="admin-row admin-project-actions">
										<button type="button" className="admin-link" onClick={() => setPickerFor(c)}>
											Change cover
										</button>
										{!c.autoCover && (
											<button type="button" className="admin-link" onClick={() => setCover(c, null)}>
												Automatic cover
											</button>
										)}
										<button type="button" className="admin-link" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
											Edit
										</button>
										<button type="button" className="admin-link admin-link-danger" onClick={() => setDeleting(c)}>
											Delete
										</button>
										<button type="button" className="admin-icon-btn" onClick={() => move(c.id, -1)} disabled={i === 0} aria-label="Move up">
											↑
										</button>
										<button
											type="button"
											className="admin-icon-btn"
											onClick={() => move(c.id, 1)}
											disabled={i === list.length - 1}
											aria-label="Move down"
										>
											↓
										</button>
									</div>
								</div>
								{open === c.id && <CategoryForm key={`${c.id}-${c.slug}-${c.name}`} category={c} save={save} onDone={() => setOpen(null)} />}
							</li>
						))}
					</ol>
				</>
			)}

			<PhotoPicker
				open={pickerFor !== null}
				title={pickerFor ? `Cover for “${pickerFor.name}”` : undefined}
				categoryId={pickerFor?.id ?? null}
				onClose={() => setPickerFor(null)}
				onPick={(m, photo) => {
					const c = pickerFor;
					setPickerFor(null);
					if (!c) return;
					void setCover(c, m.id);
					if (!photo.published) setMessage({ kind: "error", text: "That photo is in a draft project: the site shows the automatic cover until it's published." });
				}}
			/>
			<ConfirmDialog
				open={!!deleting}
				title={`Delete “${deleting?.name ?? ""}”?`}
				message={
					deleting && deleting.projectCount > 0
						? `Its ${deleting.projectCount} ${deleting.projectCount === 1 ? "project stays" : "projects stay"} (photos and all), just without a portfolio. Its page and menu link go away.`
						: "Its page and menu link go away."
				}
				confirmLabel="Delete portfolio"
				busy={busy}
				onConfirm={remove}
				onCancel={() => setDeleting(null)}
			/>
		</div>
	);
}

function CategoryForm({
	category,
	save,
	onDone,
}: {
	category: AdminCategory;
	save: (c: AdminCategory, body: Record<string, unknown>, okText: string) => Promise<void>;
	onDone: () => void;
}) {
	const [name, setName] = useState(category.name);
	const [slug, setSlug] = useState(category.slug);
	const [description, setDescription] = useState(category.description ?? "");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);
	const cleanSlug = slugify(slug);
	const dirty = name !== category.name || cleanSlug !== category.slug || description !== (category.description ?? "");

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		setErrors({});
		try {
			await save(category, { name, slug: cleanSlug, description }, `Saved “${name.trim()}”.`);
			onDone();
		} catch (err) {
			setErrors(err instanceof ApiError ? { _: err.message, ...err.errors } : { _: "Couldn't save." });
		} finally {
			setSaving(false);
		}
	};

	return (
		<form className="admin-cat-form" onSubmit={submit}>
			<div className="admin-grid-2">
				<label className="admin-field">
					<span>Name</span>
					<input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
					{errors.name && <em className="admin-err">{errors.name}</em>}
				</label>
				<label className="admin-field">
					<span>Web address</span>
					<input type="text" value={slug} maxLength={80} onChange={(e) => setSlug(e.target.value)} />
					<small className="admin-hint">
						/portfolios/{cleanSlug || "…"}
						{cleanSlug !== category.slug && " · links to the old address will stop working"}
					</small>
					{errors.slug && <em className="admin-err">{errors.slug}</em>}
				</label>
			</div>
			<label className="admin-field">
				<span>Description (optional, shown under the title on its page)</span>
				<textarea rows={2} value={description} maxLength={400} onChange={(e) => setDescription(e.target.value)} />
			</label>
			{errors._ && (
				<p className="admin-message" data-kind="error" role="alert">
					{errors._}
				</p>
			)}
			<div className="admin-row">
				<button type="submit" className="admin-btn admin-btn-primary" disabled={saving || !dirty || !name.trim() || !cleanSlug}>
					{saving ? "Saving…" : "Save"}
				</button>
				<button type="button" className="admin-link" onClick={onDone}>
					Cancel
				</button>
			</div>
		</form>
	);
}
