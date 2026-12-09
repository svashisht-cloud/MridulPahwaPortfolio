"use client";

import { useEffect, useRef, useState } from "react";
import { imageUrl, videoUrl } from "@/lib/images";
import { SITE_ASSETS, uploadKey } from "@/lib/media/keys";
import { HOME_VIDEO_LIMITS, type HomeVideo, type Settings } from "@/lib/types";
import { ApiError, api, putFile } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { prepareImage } from "./resize";
import { holdUploads } from "./Uploader";

const { minSeconds, maxSeconds, maxBytes } = HOME_VIDEO_LIMITS;
/** Players report 30.02 s for a 30 s export: allow half a second either way. */
const SLACK = 0.5;

interface Picked {
	file: File;
	url: string;
	width: number;
	height: number;
	duration: number;
}

/** Reads an MP4's size and length in the browser, or explains why it can't be used. */
async function readVideo(file: File): Promise<Picked> {
	if (file.type !== "video/mp4" && !/\.mp4$/i.test(file.name)) throw new Error("Choose an MP4 file. Most editors and phones can export one.");
	if (file.size > maxBytes) throw new Error(`That file is ${(file.size / 1048576).toFixed(0)} MB; the limit is 40 MB. Export it at 1080p (see the tips below).`);
	const url = URL.createObjectURL(file);
	const v = document.createElement("video");
	v.preload = "metadata";
	v.muted = true;
	v.src = url;
	try {
		await new Promise<void>((resolve, reject) => {
			const t = setTimeout(() => reject(new Error("timeout")), 15000);
			v.onloadedmetadata = () => {
				clearTimeout(t);
				resolve();
			};
			v.onerror = () => {
				clearTimeout(t);
				reject(new Error("decode"));
			};
		});
	} catch {
		URL.revokeObjectURL(url);
		throw new Error("This browser can't play that file. Export it as an MP4 with H.264 video, then try again.");
	}
	const { duration, videoWidth: width, videoHeight: height } = v;
	if (!width || !height || !Number.isFinite(duration)) {
		URL.revokeObjectURL(url);
		throw new Error("This file has no picture this browser can show. Export it as an MP4 with H.264 video.");
	}
	if (duration < minSeconds - SLACK || duration > maxSeconds + SLACK) {
		URL.revokeObjectURL(url);
		throw new Error(`That clip is ${duration.toFixed(1)} seconds. It must be ${minSeconds} to ${maxSeconds} seconds long.`);
	}
	return { file, url, width, height, duration };
}

/** Draws the frame showing in `video` to a JPEG file (the still frame, before its two web copies are made). */
async function grabFrame(video: HTMLVideoElement): Promise<File> {
	const canvas = document.createElement("canvas");
	canvas.width = video.videoWidth;
	canvas.height = video.videoHeight;
	canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
	const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't capture the frame."))), "image/jpeg", 0.92));
	return new File([blob], "poster.jpg", { type: "image/jpeg" });
}

/**
 * The Home page tab's "Video under the hero" card (the `home_video` setting):
 * upload an MP4 of 10–30 s (checked here before anything is sent), pick the
 * still frame by scrubbing, then a caption, a sound button, show or hide, and
 * replace or remove. The file goes up as is (no re-encoding), up to 40 MB.
 */
export function HomeVideoEditor() {
	const [saved, setSaved] = useState<HomeVideo | null | undefined>(undefined);
	const [caption, setCaption] = useState("");
	const [heading, setHeading] = useState("");
	const [text, setText] = useState("");
	const [sound, setSound] = useState(false);
	const [enabled, setEnabled] = useState(true);
	const [picked, setPicked] = useState<Picked | null>(null);
	const [frameAt, setFrameAt] = useState(1);
	const [progress, setProgress] = useState<number | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const [confirmRemove, setConfirmRemove] = useState(false);
	const scrub = useRef<HTMLVideoElement>(null);
	const fileInput = useRef<HTMLInputElement>(null);

	const fill = (v: HomeVideo | null) => {
		setSaved(v);
		setCaption(v?.caption ?? "");
		setHeading(v?.heading ?? "");
		setText(v?.text ?? "");
		setSound(v?.sound ?? false);
		setEnabled(v?.enabled ?? true);
	};

	useEffect(() => {
		api<{ settings: Settings }>("/settings")
			.then((r) => fill(r.settings.homeVideo))
			.catch((err) => setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't load the video." }));
	}, []);

	// Let go of the local file's URL when it's replaced or the card goes away.
	useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

	if (saved === undefined) return message ? <p className="admin-message" data-kind="error">{message.text}</p> : null;

	const save = async (homeVideo: HomeVideo | null, done: string) => {
		const r = await api<{ settings: Settings }>("/settings", { method: "PUT", body: { homeVideo } });
		fill(r.settings.homeVideo);
		setMessage({ kind: "ok", text: done });
	};

	const run = async (fn: () => Promise<void>) => {
		setBusy(true);
		setMessage(null);
		try {
			await fn();
		} catch (err) {
			const text = err instanceof ApiError ? (err.errors.homeVideo ?? err.message) : err instanceof Error ? err.message : "Something went wrong.";
			setMessage({ kind: "error", text });
		} finally {
			setBusy(false);
			setProgress(null);
		}
	};

	const onPick = async (file: File | undefined) => {
		if (!file) return;
		setMessage(null);
		try {
			const p = await readVideo(file);
			setPicked(p);
			setFrameAt(Math.min(1, p.duration / 2));
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : "That file can't be used." });
		}
	};

	const upload = () =>
		run(async () => {
			const v = scrub.current;
			if (!picked || !v) return;
			const release = holdUploads();
			const warn = (e: BeforeUnloadEvent) => e.preventDefault();
			window.addEventListener("beforeunload", warn);
			try {
				const poster = await prepareImage(await grabFrame(v));
				const posterKey = uploadKey(SITE_ASSETS, crypto.randomUUID(), poster.ext);
				const videoKey = `photos/${SITE_ASSETS}/${crypto.randomUUID()}.mp4`;
				const total = picked.file.size;
				setProgress(0);
				await putFile({ target: "video", key: videoKey }, picked.file, "video/mp4", picked.file.name, (n) => setProgress(n / total));
				for (const w of [2560, 1200] as const) await putFile({ target: String(w), key: posterKey }, poster.variants[w], poster.contentType, "poster", () => {});
				await save(
					{
						video: { r2Key: videoKey, width: picked.width, height: picked.height, duration: Math.round(picked.duration * 10) / 10 },
						poster: { r2Key: posterKey, width: poster.width, height: poster.height },
						caption: caption.trim(),
						heading: heading.trim(),
						text: text.trim(),
						sound,
						enabled: true,
					},
					"Uploaded. The home page shows it on its next visit.",
				);
				setPicked(null);
			} finally {
				window.removeEventListener("beforeunload", warn);
				release();
			}
		});

	const dirty =
		saved !== null &&
		(caption.trim() !== saved.caption ||
			heading.trim() !== saved.heading ||
			text.trim() !== saved.text ||
			sound !== saved.sound ||
			enabled !== saved.enabled);

	return (
		<section className="admin-panel">
			<h2>Video under the hero</h2>
			<p className="admin-hint admin-card-hint">
				A full-screen video right after the hero photos: silent, looping, {minSeconds} to {maxSeconds} seconds. It plays only while it&apos;s on screen,
				and phones get it too.
			</p>

			{picked ? (
				<div className="admin-form">
					<video
						ref={scrub}
						className="admin-video-preview"
						src={picked.url}
						muted
						playsInline
						preload="auto"
						width={picked.width}
						height={picked.height}
						onLoadedData={(e) => (e.currentTarget.currentTime = frameAt)}
					/>
					<label className="admin-field">
						<span>Still frame: shown while the video loads ({frameAt.toFixed(1)} s)</span>
						<input
							type="range"
							min={0}
							max={Math.max(0, picked.duration - 0.1)}
							step={0.1}
							value={frameAt}
							disabled={busy}
							onChange={(e) => {
								const t = Number(e.target.value);
								setFrameAt(t);
								if (scrub.current) scrub.current.currentTime = t;
							}}
						/>
					</label>
					<p className="admin-hint">
						{picked.file.name}: {picked.duration.toFixed(1)} s, {picked.width}×{picked.height}, {(picked.file.size / 1048576).toFixed(1)} MB
					</p>
					{progress !== null && (
						<progress className="admin-progress" value={progress} max={1}>
							{Math.round(progress * 100)}%
						</progress>
					)}
					<div className="admin-row">
						<button type="button" className="admin-btn admin-btn-primary" disabled={busy} onClick={() => void upload()}>
							{busy ? (progress !== null && progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : "Saving…") : "Upload this video"}
						</button>
						{!busy && (
							<button type="button" className="admin-link" onClick={() => setPicked(null)}>
								Cancel
							</button>
						)}
					</div>
				</div>
			) : saved ? (
				<form
					className="admin-form"
					onSubmit={(e) => {
						e.preventDefault();
						void run(() => save({ ...saved, caption: caption.trim(), heading: heading.trim(), text: text.trim(), sound, enabled }, "Saved. The home page updates on its next visit."));
					}}
				>
					<video
						className="admin-video-preview"
						src={videoUrl(saved.video.r2Key)}
						poster={imageUrl(saved.poster.r2Key, 1200)}
						muted
						loop
						autoPlay
						playsInline
						width={saved.video.width}
						height={saved.video.height}
					/>
					<p className="admin-hint">
						{saved.video.duration.toFixed(1)} s, {saved.video.width}×{saved.video.height}
					</p>
					<p className="admin-hint">
						Words over the video, bottom left, on a soft dark shade so they read over any clip. All optional: leave them empty for the video alone.
					</p>
					<label className="admin-field">
						<span>Small line (above the headline)</span>
						<input type="text" value={caption} maxLength={40} placeholder="Showreel 2026" onChange={(e) => setCaption(e.target.value)} />
					</label>
					<label className="admin-field">
						<span>Headline</span>
						<input type="text" value={heading} maxLength={80} placeholder="Stories in *motion*" onChange={(e) => setHeading(e.target.value)} />
						<small className="admin-hint">Put a word between *stars* to brush it in gold, like the other home headlines.</small>
					</label>
					<label className="admin-field">
						<span>Text under the headline</span>
						<textarea rows={2} value={text} maxLength={200} placeholder="Films for weddings, events and brands." onChange={(e) => setText(e.target.value)} />
					</label>
					<label className="admin-check">
						<input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
						<span>This clip has sound worth hearing: show a &quot;Sound on&quot; button (it always starts silent)</span>
					</label>
					<label className="admin-check">
						<input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
						<span>Show the video on the home page</span>
					</label>
					<div className="admin-row">
						<button type="submit" className="admin-btn admin-btn-primary" disabled={busy || !dirty}>
							{busy ? "Saving…" : "Save"}
						</button>
						<button type="button" className="admin-btn" disabled={busy} onClick={() => fileInput.current?.click()}>
							Replace video
						</button>
						<button type="button" className="admin-link admin-link-danger" disabled={busy} onClick={() => setConfirmRemove(true)}>
							Remove video
						</button>
					</div>
				</form>
			) : (
				<div className="admin-row">
					<button type="button" className="admin-btn admin-btn-primary" onClick={() => fileInput.current?.click()}>
						Choose a video
					</button>
				</div>
			)}

			{message && (
				<p className="admin-inline-status" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
					{message.text}
				</p>
			)}

			<details className="admin-hint admin-video-tips">
				<summary>How to export a video that fits</summary>
				<p>
					MP4, {minSeconds}–{maxSeconds} seconds, under 40 MB. 1080p is plenty for the web: about 8–10 Mbps keeps 30 seconds near 35 MB.
				</p>
				<ul>
					<li>iPhone: trim it in Photos, then share it and choose a smaller size, or AirDrop it to a Mac and export from QuickTime at 1080p.</li>
					<li>Premiere, Final Cut, DaVinci Resolve: H.264, 1920×1080, about 8 Mbps.</li>
					<li>Free: HandBrake with the &quot;Fast 1080p30&quot; preset.</li>
				</ul>
			</details>

			<input
				ref={fileInput}
				type="file"
				accept="video/mp4,.mp4"
				hidden
				onChange={(e) => {
					void onPick(e.target.files?.[0]);
					e.target.value = "";
				}}
			/>

			<ConfirmDialog
				open={confirmRemove}
				title="Remove the video?"
				confirmLabel="Remove"
				onCancel={() => setConfirmRemove(false)}
				message="The section disappears from the home page and the file is deleted. To hide it for now instead, untick “Show the video on the home page”."
				onConfirm={() => {
					setConfirmRemove(false);
					void run(() => save(null, "Removed. The home page no longer shows a video."));
				}}
			/>
		</section>
	);
}
