"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AdminPhoto } from "@/lib/data/admin";
import { imageUrl } from "@/lib/images";
import { HERO_HEADLINE_LINES, HERO_TEXT_SIZES, type HeroTextSize } from "@/lib/types";
import { api } from "./api";
import { SplitLetters } from "../fx/SplitLetters";
import { PhotoPicker } from "./PhotoPicker";
import { HomeTextCards } from "./SettingsEditor";
import { HomeVideoEditor } from "./HomeVideoEditor";

interface HeroState {
	photos: AdminPhoto[];
	textSize: HeroTextSize;
	headline: string[];
	max: number;
}

const SIZE_LABELS: Record<HeroTextSize, string> = { small: "Small", medium: "Medium", large: "Large" };

const SLOT_NAMES = ["Left", "Middle", "Right"];

/**
 * The real home hero (the site's `.home-hero` styles), drawn at the full size of
 * this browser window and scaled down to fit the panel, so the headline, frame
 * and crops match the home page exactly. Empty slots offer "Choose photo".
 */
function HeroPreview({
	slots,
	headline,
	textSize,
	onChoose,
}: {
	slots: (AdminPhoto | null)[];
	headline: string[];
	textSize: HeroTextSize;
	onChoose: (i: number) => void;
}) {
	const outer = useRef<HTMLDivElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const [fit, setFit] = useState<{ scale: number; height: number } | null>(null);

	useLayoutEffect(() => {
		const o = outer.current;
		const st = stage.current;
		if (!o || !st) return;
		const measure = () => {
			const scale = o.clientWidth / st.offsetWidth;
			setFit({ scale, height: st.offsetHeight * scale });
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(o);
		ro.observe(st);
		window.addEventListener("resize", measure);
		return () => {
			ro.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, []);

	return (
		<div
			ref={outer}
			className="admin-hero-preview"
			aria-label="Preview of the home hero"
			style={{ "--hero-scale": fit?.scale ?? 0.5, height: fit ? `${fit.height}px` : undefined } as React.CSSProperties}
		>
			<div ref={stage} className="admin-hero-stage">
				<section className="home-hero" data-count={slots.length} data-text={textSize}>
					<div className="home-hero__panels">
						{slots.map((p, i) => (
							<div key={i} className="home-hero__panel admin-hero-slot" data-empty={p ? undefined : ""} style={{ "--i": i } as React.CSSProperties}>
								{p ? (
									<img className="home-hero__img" src={imageUrl(p.media.r2Key, 1200)} width={p.media.width} height={p.media.height} alt={p.media.alt ?? ""} />
								) : (
									<button type="button" className="admin-hero-add" onClick={() => onChoose(i)}>
										<span aria-hidden="true">+</span>
										Choose photo
									</button>
								)}
								<span className="admin-hero-slot-name">{SLOT_NAMES[i] ?? `Photo ${i + 1}`}</span>
							</div>
						))}
					</div>
					<div className="home-hero__scrim" aria-hidden="true" />
					<p className="home-hero__headline" aria-hidden="true">
						{headline.map((line, i) => (
							<span key={i} className={i === 0 ? "home-hero__accent" : undefined}>
								<SplitLetters text={line} />
							</span>
						))}
					</p>
				</section>
			</div>
		</div>
	);
}

/**
 * The home hero: three photo slots shown the way the home page lays them out
 * (side by side, headline over them; see `HeroPreview`). Each slot is chosen from every uploaded
 * photo, can be swapped with its neighbour or cleared; the headline size
 * (small, medium, large), its lines and the whole row save at once.
 * Below it, the header and the moving band of words (settings cards). With no photos chosen, the site picks from the featured projects.
 */
export function HeroEditor() {
	const [saved, setSaved] = useState<HeroState | null>(null);
	const [slots, setSlots] = useState<(AdminPhoto | null)[]>([]);
	const [textSize, setTextSize] = useState<HeroTextSize>("medium");
	// Always HERO_HEADLINE_LINES entries while editing; empty ones are dropped on save.
	const [headline, setHeadline] = useState<string[]>([]);
	const [picking, setPicking] = useState<number | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

	const fill = (h: HeroState) => {
		setSaved(h);
		setSlots(Array.from({ length: h.max }, (_, i) => h.photos[i] ?? null));
		setTextSize(h.textSize);
		setHeadline(Array.from({ length: HERO_HEADLINE_LINES }, (_, i) => h.headline[i] ?? ""));
	};

	useEffect(() => {
		api<HeroState>("/hero")
			.then(fill)
			.catch((err) => setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't load the hero." }));
	}, []);

	if (!saved) return message ? <p className="admin-message" data-kind="error">{message.text}</p> : <p className="admin-loading">Loading…</p>;

	const ids = slots.flatMap((s) => (s ? [s.media.id] : []));
	const lines = headline.map((l) => l.trim()).filter(Boolean);
	const dirty =
		textSize !== saved.textSize ||
		JSON.stringify(lines) !== JSON.stringify(saved.headline) ||
		JSON.stringify(ids) !== JSON.stringify(saved.photos.map((p) => p.media.id));
	const setSlot = (i: number, p: AdminPhoto | null) => {
		setMessage(null);
		setSlots((s) => s.map((x, j) => (j === i ? p : x)));
	};
	const swap = (i: number, j: number) => {
		setMessage(null);
		setSlots((s) => {
			const next = [...s];
			[next[i], next[j]] = [next[j], next[i]];
			return next;
		});
	};

	const onSave = async () => {
		setBusy(true);
		setMessage(null);
		try {
			fill(await api<HeroState>("/hero", { method: "PUT", body: { ids, textSize, headline: lines } }).then((r) => ({ ...r, max: saved.max })));
			setMessage({ kind: "ok", text: "Saved. The home page updates on its next visit." });
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't save the hero." });
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="admin-settings">
			<div className="admin-editor-head">
				<h1>Home page</h1>
				<p className="admin-hint">
					The {saved.max} photos at the very top of the home page, left to right, with the headline over them. On phones they take turns, one at a time. Darker,
					moodier photos work best so the white headline reads clearly.
				</p>
			</div>

			<section className="admin-panel">
				<div className="admin-grid-2">
					{headline.map((line, i) => (
						<label key={i} className="admin-field">
							<span>{i === 0 ? "Headline, first line (ivory)" : "Headline, second line (white)"}</span>
							<input
								type="text"
								value={line}
								maxLength={40}
								placeholder={i === 0 ? "Timeless visuals for" : "Optional"}
								onChange={(e) => {
									setMessage(null);
									setHeadline((h) => h.map((x, j) => (j === i ? e.target.value : x)));
								}}
							/>
						</label>
					))}
				</div>
				<p className="admin-hint">Keep each line short: a long line wraps onto two on smaller screens.</p>

				<div className="admin-hero-size">
					<span id="hero-size-label">Headline size</span>
					<div className="admin-segmented" role="radiogroup" aria-labelledby="hero-size-label">
						{HERO_TEXT_SIZES.map((s) => (
							<label key={s}>
								<input
									type="radio"
									name="hero-text-size"
									value={s}
									checked={textSize === s}
									onChange={() => {
										setMessage(null);
										setTextSize(s);
									}}
								/>
								<span>{SIZE_LABELS[s]}</span>
							</label>
						))}
					</div>
				</div>

				<HeroPreview slots={slots} headline={lines.length > 0 ? lines : saved.headline} textSize={textSize} onChoose={setPicking} />

				<ol className="admin-hero-controls">
					{slots.map((p, i) => (
						<li key={i}>
							<strong>{SLOT_NAMES[i] ?? `Photo ${i + 1}`}</strong>
							<span className="admin-hint">
								{p ? (
									<>
										From “{p.projectTitle}”{!p.published && <em> · draft: hidden until the project is published</em>}
									</>
								) : (
									"Empty"
								)}
							</span>
							<span className="admin-row">
								<button type="button" className="admin-btn" onClick={() => setPicking(i)}>
									{p ? "Change" : "Choose"}
								</button>
								<button type="button" className="admin-icon-btn" aria-label={`Move ${SLOT_NAMES[i]} photo left`} disabled={i === 0} onClick={() => swap(i, i - 1)}>
									←
								</button>
								<button
									type="button"
									className="admin-icon-btn"
									aria-label={`Move ${SLOT_NAMES[i]} photo right`}
									disabled={i === slots.length - 1}
									onClick={() => swap(i, i + 1)}
								>
									→
								</button>
								{p && (
									<button type="button" className="admin-link admin-link-danger" onClick={() => setSlot(i, null)}>
										Remove
									</button>
								)}
							</span>
						</li>
					))}
				</ol>

				{ids.length === 0 && (
					<p className="admin-hint">No photos chosen: the home page picks automatically from your featured projects.</p>
				)}

				<div className="admin-row">
					<button type="button" className="admin-btn admin-btn-primary" disabled={busy || !dirty || lines.length === 0} onClick={() => void onSave()}>
						{busy ? "Saving…" : "Save hero"}
					</button>
					{dirty && !busy && (
						<button type="button" className="admin-link" onClick={() => fill(saved)}>
							Discard changes
						</button>
					)}
					{message && (
						<span className="admin-inline-status" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
							{message.text}
						</span>
					)}
				</div>
			</section>

			<HomeVideoEditor />

			<HomeTextCards />

			<PhotoPicker
				open={picking !== null}
				title={picking !== null ? `Choose the ${(SLOT_NAMES[picking] ?? "").toLowerCase()} photo` : undefined}
				onClose={() => setPicking(null)}
				onPick={(_, photo) => {
					if (picking === null) return;
					// A photo can only be in one slot: picking it again moves it here.
					setSlots((s) => s.map((x, j) => (j === picking ? photo : x?.media.id === photo.media.id ? null : x)));
					setMessage(null);
					setPicking(null);
				}}
			/>
		</div>
	);
}
