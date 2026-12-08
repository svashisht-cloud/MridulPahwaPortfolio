"use client";

import { useEffect, useMemo, useState } from "react";
import { EVENT_TYPES, REVIEW_LIMITS, reviewInviteText } from "@/lib/reviews";
import type { AdminReview, ReviewLink, ReviewStatus, Settings } from "@/lib/types";
import { ApiError, api } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { useReorder } from "./useReorder";

interface ProjectOption {
	id: string;
	title: string;
	status: "draft" | "published";
}

interface Loaded {
	reviews: AdminReview[];
	links: ReviewLink[];
	projects: ProjectOption[];
}

type Filter = ReviewStatus | "all";

const FILTERS: { id: Filter; label: string }[] = [
	{ id: "new", label: "New" },
	{ id: "approved", label: "Approved" },
	{ id: "hidden", label: "Hidden" },
	{ id: "all", label: "All" },
];

const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const origin = () => (typeof window === "undefined" ? "" : window.location.origin);

/**
 * Reviews: an inbox of what customers sent (approve, hide, edit, attach to a
 * project, show on home, delete), the order of the home reviews, reviews typed
 * in by hand, and the review links to send customers.
 */
export function ReviewsEditor() {
	const [data, setData] = useState<Loaded | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [filter, setFilter] = useState<Filter>("new");
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const [confirm, setConfirm] = useState<AdminReview | null>(null);
	const [adding, setAdding] = useState(false);

	const load = () =>
		api<Loaded>("/reviews")
			.then((d) => {
				setData(d);
				// Open on "Approved" when nothing is waiting.
				setFilter((f) => (f === "new" && !d.reviews.some((r) => r.status === "new") ? "approved" : f));
			})
			.catch((err) => setLoadError(err instanceof Error ? err.message : "Couldn't load the reviews."));

	useEffect(() => {
		void load();
	}, []);

	const featured = useMemo(
		() => (data?.reviews ?? []).filter((r) => r.status === "approved" && r.featured).sort((a, b) => a.sortOrder - b.sortOrder),
		[data],
	);
	const reorder = useReorder(featured, async (ids) => {
		setData((d) => (d ? { ...d, reviews: d.reviews.map((r) => (ids.includes(r.id) ? { ...r, sortOrder: ids.indexOf(r.id) + 1 } : r)) } : d));
		try {
			await api("/reviews/reorder", { method: "POST", body: { ids } });
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't save the order." });
			void load();
		}
	});

	if (loadError)
		return (
			<p className="admin-message" data-kind="error">
				{loadError}
			</p>
		);
	if (!data) return <p className="admin-loading">Loading…</p>;

	const replace = (r: AdminReview) => setData((d) => (d ? { ...d, reviews: d.reviews.map((x) => (x.id === r.id ? r : x)) } : d));

	async function patch(r: AdminReview, body: Record<string, unknown>, done?: string): Promise<boolean> {
		setMessage(null);
		try {
			const res = await api<{ review: AdminReview }>(`/reviews/${r.id}`, { method: "PATCH", body });
			replace(res.review);
			if (done) setMessage({ kind: "ok", text: done });
			return true;
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't save." });
			return false;
		}
	}

	async function remove(r: AdminReview) {
		try {
			await api(`/reviews/${r.id}`, { method: "DELETE" });
			setData((d) => (d ? { ...d, reviews: d.reviews.filter((x) => x.id !== r.id) } : d));
			setMessage({ kind: "ok", text: "Review deleted." });
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't delete." });
		}
		setConfirm(null);
	}

	const count = (f: Filter) => (f === "all" ? data.reviews.length : data.reviews.filter((r) => r.status === f).length);
	const shown = data.reviews.filter((r) => filter === "all" || r.status === filter);

	return (
		<div className="admin-reviews">
			<div className="admin-editor-head">
				<h1>Reviews</h1>
				<p className="admin-hint">
					Reviews from the form wait here as New. Nothing shows on the site until you approve it. Approved reviews show on their project&apos;s page and on /reviews; switch on
					&quot;Show on home&quot; for the home page.
				</p>
			</div>
			{message && (
				<p className="admin-message" data-kind={message.kind === "error" ? "error" : undefined} role={message.kind === "error" ? "alert" : "status"}>
					{message.text}
				</p>
			)}

			<LinksPanel links={data.links} projects={data.projects} onChange={(links) => setData({ ...data, links })} />

			<section className="admin-panel">
				<div className="admin-list-head">
					<div className="admin-chips" role="tablist" aria-label="Filter reviews">
						{FILTERS.map((f) => (
							<button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className="admin-chip" onClick={() => setFilter(f.id)}>
								{f.label} <span>{count(f.id)}</span>
							</button>
						))}
					</div>
					<button type="button" className="admin-btn" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
						{adding ? "Close" : "+ Add a review"}
					</button>
				</div>
				{adding && (
					<ReviewForm
						projects={data.projects}
						submitLabel="Add review"
						hint="For a review you got on WhatsApp, Google or by email. It's approved when you add it."
						onCancel={() => setAdding(false)}
						onSubmit={async (body) => {
							const res = await api<{ review: AdminReview }>("/reviews", { method: "POST", body });
							setData((d) => (d ? { ...d, reviews: [res.review, ...d.reviews] } : d));
							setAdding(false);
							setFilter("approved");
							setMessage({ kind: "ok", text: "Review added. It's on the site within a few seconds." });
						}}
					/>
				)}
				{shown.length === 0 ? (
					<p className="admin-hint">{filter === "new" ? "No new reviews. Send a review link from the panel above." : "Nothing here."}</p>
				) : (
					<ul className="admin-review-list">
						{shown.map((r) => (
							<ReviewItem key={r.id} review={r} projects={data.projects} onPatch={(body, done) => patch(r, body, done)}
								onSave={async (body) => {
									const res = await api<{ review: AdminReview }>(`/reviews/${r.id}`, { method: "PATCH", body });
									replace(res.review);
									setMessage({ kind: "ok", text: "Saved." });
								}}
								onDelete={() => setConfirm(r)} />
						))}
					</ul>
				)}
			</section>

			<section className="admin-panel">
				<h2>On the home page</h2>
				<p className="admin-hint admin-card-hint">
					Approved reviews with &quot;Show on home&quot; on, in this order (up to 8). Drag, or use the arrows. The &quot;Trusted by&quot; strip under them is in Site
					settings.
				</p>
				{featured.length === 0 ? (
					<p className="admin-hint">None yet. The home section shows only the Trusted-by strip, or hides when that is empty too.</p>
				) : (
					<ol className="admin-review-order">
						{reorder.list.map((r, i) => (
							<li key={r.id} {...reorder.itemProps(r.id)} className="admin-review-order-row">
								<span className="admin-drag" aria-hidden="true">
									⋮⋮
								</span>
								<span className="admin-review-order-text">
									<strong>{r.name}</strong> {r.body.slice(0, 90)}
									{r.body.length > 90 ? "…" : ""}
								</span>
								<span className="admin-move">
									<button type="button" className="admin-icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => reorder.move(r.id, -1)}>
										↑
									</button>
									<button
										type="button"
										className="admin-icon-btn"
										aria-label="Move down"
										disabled={i === featured.length - 1}
										onClick={() => reorder.move(r.id, 1)}
									>
										↓
									</button>
								</span>
							</li>
						))}
					</ol>
				)}
			</section>

			<GoogleCard />

			<ConfirmDialog
				open={confirm !== null}
				title="Delete this review?"
				message={confirm ? `${confirm.name}'s review will be deleted for good. To take it off the site but keep it, use Hide instead.` : ""}
				onConfirm={() => confirm && remove(confirm)}
				onCancel={() => setConfirm(null)}
			/>
		</div>
	);
}

// ---------- one review ----------

function Stars({ n }: { n: number | null }) {
	if (!n) return <span className="admin-hint">No rating</span>;
	return (
		<span className="admin-stars" aria-label={`${n} out of 5`}>
			{"★".repeat(n)}
			<span aria-hidden="true">{"★".repeat(5 - n)}</span>
		</span>
	);
}

const STATUS_LABEL: Record<ReviewStatus, string> = { new: "New", approved: "Approved", hidden: "Hidden" };

function ReviewItem({
	review: r,
	projects,
	onPatch,
	onSave,
	onDelete,
}: {
	review: AdminReview;
	projects: ProjectOption[];
	onPatch: (body: Record<string, unknown>, done?: string) => Promise<boolean>;
	/** Like onPatch, but throws (so the form can show field errors). */
	onSave: (body: Record<string, unknown>) => Promise<void>;
	onDelete: () => void;
}) {
	const [editing, setEditing] = useState(false);
	const project = projects.find((p) => p.id === r.projectId);

	if (editing)
		return (
			<li className="admin-review" data-status={r.status}>
				<ReviewForm
					projects={projects}
					initial={r}
					submitLabel="Save changes"
					onCancel={() => setEditing(false)}
					onSubmit={async (body) => {
						await onSave(body);
						setEditing(false);
					}}
				/>
			</li>
		);

	const approve = () => void onPatch({ status: "approved" }, "Approved. It's on the site within a few seconds.");

	return (
		<li className="admin-review" data-status={r.status}>
			<div className="admin-review-head">
				<Stars n={r.rating} />
				<span className="admin-badge" data-status={r.status}>
					{STATUS_LABEL[r.status]}
				</span>
				{r.featured && r.status === "approved" && <span className="admin-badge admin-badge-hero">On home</span>}
				<span className="admin-hint">
					{date(r.createdAt)} · {r.source === "admin" ? "added by you" : "from the form"}
				</span>
			</div>
			<p className="admin-review-body">{r.body}</p>
			<p className="admin-review-by">
				<strong>{r.name}</strong>
				{[r.event, r.city].filter(Boolean).length > 0 && <> · {[r.event, r.city].filter(Boolean).join(" · ")}</>}
				{r.email && (
					<>
						{" "}
						· <a href={`mailto:${r.email}`}>{r.email}</a> <span className="admin-hint">(private)</span>
					</>
				)}
			</p>
			{!r.consent && (
				<div className="admin-review-warn">
					<p>The customer didn&apos;t tick permission to show this on the site, so it can&apos;t be approved. If they&apos;ve said yes since (on WhatsApp, say), record it:</p>
					<label className="admin-check">
						<input type="checkbox" checked={false} onChange={() => void onPatch({ consent: true }, "Permission recorded. You can approve it now.")} />
						They gave permission to show it
					</label>
				</div>
			)}
			<div className="admin-row admin-review-actions">
				<label className="admin-review-project">
					<span className="admin-hint">Project</span>
					<select
						value={r.projectId ?? ""}
						onChange={(e) => void onPatch({ projectId: e.target.value || null }, e.target.value ? "Attached to the project." : "No longer attached to a project.")}
					>
						<option value="">None</option>
						{projects.map((p) => (
							<option key={p.id} value={p.id}>
								{p.title}
								{p.status === "draft" ? " (draft)" : ""}
							</option>
						))}
					</select>
				</label>
				{project?.status === "draft" && r.status === "approved" && <span className="admin-hint">Shows on the project once it is published.</span>}
				{r.status !== "approved" && (
					<button type="button" className="admin-btn admin-btn-primary" onClick={approve} disabled={!r.consent} title={r.consent ? undefined : "Needs the customer's permission first"}>
						Approve
					</button>
				)}
				{r.status === "approved" && (
					<label className="admin-check">
						<input type="checkbox" checked={r.featured} onChange={(e) => void onPatch({ featured: e.target.checked }, e.target.checked ? "Now on the home page." : "Taken off the home page.")} />
						Show on home
					</label>
				)}
				{r.status !== "hidden" && (
					<button type="button" className="admin-btn" onClick={() => void onPatch({ status: "hidden", featured: false }, "Hidden from the site.")}>
						Hide
					</button>
				)}
				<button type="button" className="admin-link" onClick={() => setEditing(true)}>
					Edit
				</button>
				<button type="button" className="admin-link admin-link-danger" onClick={onDelete}>
					Delete
				</button>
			</div>
		</li>
	);
}

// ---------- add / edit form ----------

interface FormState {
	name: string;
	event: string;
	city: string;
	rating: number | null;
	body: string;
	email: string;
	projectId: string;
	featured: boolean;
	consent: boolean;
}

function ReviewForm({
	projects,
	initial,
	submitLabel,
	hint,
	onSubmit,
	onCancel,
}: {
	projects: ProjectOption[];
	initial?: AdminReview;
	submitLabel: string;
	hint?: string;
	onSubmit: (body: Record<string, unknown>) => Promise<unknown>;
	onCancel: () => void;
}) {
	const [f, setF] = useState<FormState>({
		name: initial?.name ?? "",
		event: initial?.event ?? "",
		city: initial?.city ?? "",
		// A new review starts at 5 stars; an existing one keeps what it has, "no rating" included.
		rating: initial ? initial.rating : 5,
		body: initial?.body ?? "",
		email: initial?.email ?? "",
		projectId: initial?.projectId ?? "",
		featured: initial?.featured ?? false,
		consent: initial?.consent ?? true,
	});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const set = (p: Partial<FormState>) => setF({ ...f, ...p });

	return (
		<form
			className="admin-form admin-review-form"
			onSubmit={async (e) => {
				e.preventDefault();
				setBusy(true);
				setErrors({});
				setError(null);
				try {
					const all: Record<string, unknown> = { ...f, projectId: f.projectId || null };
					if (!initial) {
						await onSubmit({ ...all, status: "approved", consent: true });
					} else {
						// Only what changed, so a typo fix can't move the review or touch its stars.
						const was: Record<string, unknown> = {
							name: initial.name,
							event: initial.event ?? "",
							city: initial.city ?? "",
							rating: initial.rating,
							body: initial.body,
							email: initial.email ?? "",
							projectId: initial.projectId,
							featured: initial.featured,
							consent: initial.consent,
						};
						const changed = Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== was[k]));
						// Taking permission back also takes an approved review off the site.
						if (changed.consent === false && initial.status === "approved") changed.status = "hidden";
						await onSubmit(changed);
					}
				} catch (err) {
					if (err instanceof ApiError) setErrors(err.errors);
					setError(err instanceof Error ? err.message : "Couldn't save.");
				} finally {
					setBusy(false);
				}
			}}
		>
			{hint && <p className="admin-hint">{hint}</p>}
			<label className="admin-field">
				<span>Review</span>
				<textarea rows={5} value={f.body} maxLength={REVIEW_LIMITS.bodyMax} onChange={(e) => set({ body: e.target.value })} required />
				{errors.body && <em>{errors.body}</em>}
			</label>
			<div className="admin-row">
				<label className="admin-field">
					<span>Name(s)</span>
					<input type="text" value={f.name} maxLength={REVIEW_LIMITS.name} onChange={(e) => set({ name: e.target.value })} required />
					{errors.name && <em>{errors.name}</em>}
				</label>
				<label className="admin-field">
					<span>Event</span>
					<input type="text" list="admin-event-types" value={f.event} maxLength={REVIEW_LIMITS.event} onChange={(e) => set({ event: e.target.value })} />
					<datalist id="admin-event-types">
						{EVENT_TYPES.map((t) => (
							<option key={t} value={t} />
						))}
					</datalist>
				</label>
				<label className="admin-field">
					<span>City</span>
					<input type="text" value={f.city} maxLength={REVIEW_LIMITS.city} onChange={(e) => set({ city: e.target.value })} />
				</label>
			</div>
			<div className="admin-row">
				<label className="admin-field">
					<span>Stars</span>
					<select value={f.rating ?? ""} onChange={(e) => set({ rating: e.target.value ? Number(e.target.value) : null })}>
						<option value="">No rating</option>
						{[5, 4, 3, 2, 1].map((n) => (
							<option key={n} value={n}>
								{"★".repeat(n)}
							</option>
						))}
					</select>
				</label>
				<label className="admin-field">
					<span>Project</span>
					<select value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
						<option value="">None</option>
						{projects.map((p) => (
							<option key={p.id} value={p.id}>
								{p.title}
								{p.status === "draft" ? " (draft)" : ""}
							</option>
						))}
					</select>
					{errors.projectId && <em>{errors.projectId}</em>}
				</label>
				<label className="admin-field">
					<span>Email (private)</span>
					<input type="email" value={f.email} maxLength={REVIEW_LIMITS.email} onChange={(e) => set({ email: e.target.value })} />
					{errors.email && <em>{errors.email}</em>}
				</label>
			</div>
			{!initial && (
				<label className="admin-check">
					<input type="checkbox" checked={f.featured} onChange={(e) => set({ featured: e.target.checked })} />
					Show on home
				</label>
			)}
			{initial && (
				<label className="admin-check">
					<input type="checkbox" checked={f.consent} onChange={(e) => set({ consent: e.target.checked })} />
					The customer gave permission to show it
				</label>
			)}
			{error && (
				<p className="admin-message" data-kind="error" role="alert">
					{error}
				</p>
			)}
			<div className="admin-row">
				<button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
					{busy ? "Saving…" : submitLabel}
				</button>
				<button type="button" className="admin-link" onClick={onCancel}>
					Cancel
				</button>
			</div>
		</form>
	);
}

// ---------- links ----------

function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
	const [done, setDone] = useState(false);
	return (
		<button
			type="button"
			className="admin-btn"
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(text);
					setDone(true);
					setTimeout(() => setDone(false), 1600);
				} catch {
					window.prompt("Copy this link:", text);
				}
			}}
		>
			{done ? "Copied" : label}
		</button>
	);
}

const waShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

function LinksPanel({ links, projects, onChange }: { links: ReviewLink[]; projects: ProjectOption[]; onChange: (l: ReviewLink[]) => void }) {
	const [projectId, setProjectId] = useState("");
	const [label, setLabel] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const general = `${origin()}/review`;

	async function create(e: React.FormEvent) {
		e.preventDefault();
		setBusy(true);
		setError(null);
		try {
			const { link } = await api<{ link: ReviewLink }>("/review-links", { method: "POST", body: { projectId: projectId || null, label } });
			onChange([link, ...links]);
			setProjectId("");
			setLabel("");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Couldn't make the link.");
		} finally {
			setBusy(false);
		}
	}

	async function setActive(l: ReviewLink, active: boolean) {
		try {
			await api(`/review-links/${l.id}`, { method: "PATCH", body: { active } });
			onChange(links.map((x) => (x.id === l.id ? { ...x, active } : x)));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Couldn't change the link.");
		}
	}

	async function remove(l: ReviewLink) {
		if (!window.confirm("Delete this link? Anyone who has it will see “not found”. Reviews sent through it stay.")) return;
		try {
			await api(`/review-links/${l.id}`, { method: "DELETE" });
			onChange(links.filter((x) => x.id !== l.id));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Couldn't delete the link.");
		}
	}

	return (
		<section className="admin-panel">
			<h2>Ask for a review</h2>
			<p className="admin-hint admin-card-hint">
				Send a customer a link to the review form. A link made for a project shows its cover and attaches the review to it, so it&apos;s ready to approve.
			</p>
			<div className="admin-row admin-link-row">
				<code className="admin-code">{general}</code>
				<CopyButton text={general} />
				<a className="admin-btn" href={waShare(reviewInviteText(general))} target="_blank" rel="noopener noreferrer">
					Share on WhatsApp
				</a>
			</div>
			<form className="admin-row admin-link-new" onSubmit={create}>
				<select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
					<option value="">Any project</option>
					{projects.map((p) => (
						<option key={p.id} value={p.id}>
							{p.title}
							{p.status === "draft" ? " (draft)" : ""}
						</option>
					))}
				</select>
				<input type="text" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={REVIEW_LIMITS.label} placeholder="Who it's for, e.g. Aanya & Kabir" aria-label="Who it's for" />
				<button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
					{busy ? "Making…" : "Make a link"}
				</button>
			</form>
			{error && (
				<p className="admin-message" data-kind="error" role="alert">
					{error}
				</p>
			)}
			{links.length > 0 && (
				<ul className="admin-review-links">
					{links.map((l) => {
						const url = `${origin()}/review/${l.code}`;
						return (
							<li key={l.id} data-off={!l.active || undefined}>
								<span className="admin-review-link-what">
									<strong>{l.label || "No name"}</strong>
									<span className="admin-hint">
										{l.projectTitle ?? "Any project"} · {l.reviewCount} review{l.reviewCount === 1 ? "" : "s"} · {date(l.createdAt)}
										{!l.active && " · switched off"}
									</span>
								</span>
								{l.active && <CopyButton text={url} />}
								{l.active && (
									<a className="admin-btn" href={waShare(reviewInviteText(url, l.label))} target="_blank" rel="noopener noreferrer">
										WhatsApp
									</a>
								)}
								<button type="button" className="admin-link" onClick={() => void setActive(l, !l.active)}>
									{l.active ? "Switch off" : "Switch on"}
								</button>
								<button type="button" className="admin-link admin-link-danger" onClick={() => void remove(l)}>
									Delete
								</button>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}

// ---------- Google ----------

/** Optional: after sending a review, the form offers this link (your Google Business "ask for reviews" link). */
function GoogleCard() {
	const [saved, setSaved] = useState<string | null>(null);
	const [value, setValue] = useState("");
	const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

	useEffect(() => {
		api<{ settings: Settings }>("/settings")
			.then((r) => {
				setSaved(r.settings.googleReviewUrl);
				setValue(r.settings.googleReviewUrl);
			})
			.catch(() => setSaved(""));
	}, []);
	if (saved === null) return null;

	return (
		<section className="admin-panel">
			<h2>Google reviews (optional)</h2>
			<p className="admin-hint admin-card-hint">
				Paste your Google Business &quot;Ask for reviews&quot; link. After someone sends a review here, the thank-you suggests posting it on Google too.
			</p>
			<form
				className="admin-row"
				onSubmit={async (e) => {
					e.preventDefault();
					setStatus(null);
					try {
						const r = await api<{ settings: Settings }>("/settings", { method: "PUT", body: { googleReviewUrl: value.trim() } });
						setSaved(r.settings.googleReviewUrl);
						setStatus({ kind: "ok", text: "Saved." });
					} catch (err) {
						const msg = err instanceof ApiError ? (err.errors.googleReviewUrl ?? err.message) : "Couldn't save.";
						setStatus({ kind: "error", text: msg });
					}
				}}
			>
				<input type="url" value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://g.page/r/…/review" aria-label="Google review link" maxLength={500} />
				<button type="submit" className="admin-btn admin-btn-primary" disabled={value.trim() === saved}>
					Save
				</button>
				{status && (
					<span className="admin-inline-status" data-kind={status.kind}>
						{status.text}
					</span>
				)}
			</form>
		</section>
	);
}
