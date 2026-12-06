"use client";

import { useEffect, useState } from "react";
import { imageUrl } from "@/lib/images";
import type { AdminProjectSummary } from "@/lib/data/admin";
import { ApiError, api } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { useReorder } from "./useReorder";

export function ProjectList({ onOpen }: { onOpen: (id: string) => void }) {
	const [projects, setProjects] = useState<AdminProjectSummary[] | null>(null);
	const [title, setTitle] = useState("");
	const [creating, setCreating] = useState(false);
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const [deleting, setDeleting] = useState<AdminProjectSummary | null>(null);
	const [busy, setBusy] = useState(false);

	const load = () =>
		api<{ projects: AdminProjectSummary[] }>("/projects")
			.then((r) => setProjects(r.projects))
			.catch((err) => setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't load projects." }));

	useEffect(() => {
		void load();
	}, []);

	const error = (err: unknown, fallback: string) => setMessage({ kind: "error", text: err instanceof Error ? err.message : fallback });

	const { list, itemProps, move } = useReorder(projects ?? [], async (ids) => {
		const previous = projects ?? [];
		setProjects(ids.map((id) => previous.find((p) => p.id === id)!));
		try {
			await api("/projects/reorder", { method: "POST", body: { ids } });
			setMessage({ kind: "ok", text: "Order saved." });
		} catch (err) {
			setProjects(previous);
			error(err, "Couldn't save the order.");
		}
	});

	const create = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!title.trim()) return;
		setCreating(true);
		try {
			const { id } = await api<{ id: string }>("/projects", { method: "POST", body: { title } });
			onOpen(id);
		} catch (err) {
			error(err, "Couldn't create the project.");
			setCreating(false);
		}
	};

	const patch = async (p: AdminProjectSummary, body: { status?: "draft" | "published"; featured?: boolean }, okText: string) => {
		try {
			await api(`/projects/${p.id}`, { method: "PATCH", body });
			setProjects((all) => all?.map((x) => (x.id === p.id ? { ...x, ...body } : x)) ?? null);
			setMessage({ kind: "ok", text: okText });
		} catch (err) {
			error(err, err instanceof ApiError && err.status === 422 ? "Couldn't change that." : "Couldn't save.");
		}
	};

	const remove = async () => {
		if (!deleting) return;
		setBusy(true);
		try {
			await api(`/projects/${deleting.id}`, { method: "DELETE" });
			setProjects((all) => all?.filter((x) => x.id !== deleting.id) ?? null);
			setMessage({ kind: "ok", text: `Deleted “${deleting.title}”.` });
			setDeleting(null);
		} catch (err) {
			error(err, "Couldn't delete.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="admin-list">
			<div className="admin-list-head">
				<h1>Projects</h1>
				<form className="admin-row" onSubmit={create}>
					<input
						type="text"
						placeholder="New project title"
						value={title}
						maxLength={200}
						onChange={(e) => setTitle(e.target.value)}
						aria-label="New project title"
					/>
					<button type="submit" className="admin-btn admin-btn-primary" disabled={creating || !title.trim()}>
						{creating ? "Creating…" : "New project"}
					</button>
				</form>
			</div>

			{message && (
				<p className="admin-message" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
					{message.text}
				</p>
			)}

			{projects === null ? (
				<p className="admin-loading">Loading…</p>
			) : projects.length === 0 ? (
				<p className="admin-empty">No projects yet. Create the first one above.</p>
			) : (
				<>
					<p className="admin-hint">Drag to reorder (or use the arrows). This is the order on the Projects page.</p>
					<ol className="admin-projects">
						{list.map((p, i) => (
							<li key={p.id} className="admin-project-row" {...itemProps(p.id)}>
								<span className="admin-drag" aria-hidden="true">
									⋮⋮
								</span>
								<div className="admin-project-thumb">
									{p.cover ? (
										<img src={imageUrl(p.cover.r2Key, 1200)} width={p.cover.width} height={p.cover.height} alt="" loading="lazy" draggable={false} />
									) : (
										<span>No photo</span>
									)}
								</div>
								<div className="admin-project-info">
									<button type="button" className="admin-project-title" onClick={() => onOpen(p.id)}>
										{p.title}
									</button>
									<span className="admin-hint">
										{p.categoryName ?? "No category"} · {p.mediaCount} {p.mediaCount === 1 ? "item" : "items"}
									</span>
								</div>
								<span className="admin-status" data-status={p.status}>
									{p.status === "published" ? "Published" : "Draft"}
								</span>
								<div className="admin-row admin-project-actions">
									<label className="admin-check">
										<input
											type="checkbox"
											checked={p.featured}
											onChange={(e) =>
												patch(p, { featured: e.target.checked }, e.target.checked ? `“${p.title}” is on the home page.` : `“${p.title}” left the home page.`)
											}
										/>
										Home
									</label>
									<button
										type="button"
										className="admin-link"
										disabled={p.status === "draft" && !p.cover}
										title={p.status === "draft" && !p.cover ? "Add a photo first" : undefined}
										onClick={() =>
											patch(
												p,
												{ status: p.status === "published" ? "draft" : "published" },
												p.status === "published" ? `“${p.title}” is hidden now.` : `“${p.title}” is live.`,
											)
										}
									>
										{p.status === "published" ? "Unpublish" : "Publish"}
									</button>
									<button type="button" className="admin-link" onClick={() => onOpen(p.id)}>
										Edit
									</button>
									<button type="button" className="admin-link admin-link-danger" onClick={() => setDeleting(p)}>
										Delete
									</button>
									<button type="button" className="admin-icon-btn" onClick={() => move(p.id, -1)} disabled={i === 0} aria-label="Move up">
										↑
									</button>
									<button
										type="button"
										className="admin-icon-btn"
										onClick={() => move(p.id, 1)}
										disabled={i === list.length - 1}
										aria-label="Move down"
									>
										↓
									</button>
								</div>
							</li>
						))}
					</ol>
				</>
			)}

			<ConfirmDialog
				open={!!deleting}
				title={`Delete “${deleting?.title ?? ""}”?`}
				message="The project, its photos and their originals are removed for good."
				confirmLabel="Delete project"
				busy={busy}
				onConfirm={remove}
				onCancel={() => setDeleting(null)}
			/>
		</div>
	);
}
