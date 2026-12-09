"use client";

import { useEffect, useRef, useState } from "react";
import { uploadKey } from "@/lib/media/keys";
import type { ImageMedia } from "@/lib/types";
import { api, putFile } from "./api";
import { checkFile, prepareImage } from "./resize";

/** Uploaders with files still waiting or sending. The admin's tabs check it before leaving the page. */
let activeUploaders = 0;
export const uploadsInProgress = () => activeUploaders > 0;
/** Other uploaders (the home video) count too: tab switches ask first while one runs. Returns the release. */
export function holdUploads(): () => void {
	activeUploaders++;
	return () => {
		activeUploaders--;
	};
}

type Status = "queued" | "preparing" | "uploading" | "saving" | "done" | "error";

interface Job {
	key: number;
	mediaId: string;
	file: File;
	status: Status;
	progress: number; // 0..1 of bytes sent
	error?: string;
}

const CONCURRENCY = 2;
const STATUS_TEXT: Record<Status, string> = {
	queued: "Waiting",
	preparing: "Making web copies",
	uploading: "Uploading",
	saving: "Saving",
	done: "Done",
	error: "Failed",
};

let nextKey = 1;

type Update = (key: number, patch: Partial<Job>) => void;

/** One photo, start to finish. Resolves with the saved row. */
async function processJob(job: Job, projectId: string, update: Update): Promise<ImageMedia> {
	update(job.key, { status: "preparing" });
	const img = await prepareImage(job.file);
	const mediaId = job.mediaId;
	const key = uploadKey(projectId, mediaId, img.ext);

	const parts: { target: string; blob: Blob; type: string }[] = [
		{ target: "2560", blob: img.variants[2560], type: img.contentType },
		{ target: "1200", blob: img.variants[1200], type: img.contentType },
		{ target: "original", blob: job.file, type: job.file.type },
	];
	const total = parts.reduce((n, p) => n + p.blob.size, 0);
	let done = 0;
	update(job.key, { status: "uploading", progress: 0 });
	for (const part of parts) {
		await putFile({ target: part.target, key }, part.blob, part.type, job.file.name, (loaded) =>
			update(job.key, { progress: Math.min(1, (done + loaded) / total) }),
		);
		done += part.blob.size;
	}

	update(job.key, { status: "saving", progress: 1 });
	const { media } = await api<{ media: ImageMedia }>(`/projects/${projectId}/media`, {
		method: "POST",
		body: { id: mediaId, r2Key: key, width: img.width, height: img.height, blurData: img.blurData, alt: null },
	});
	update(job.key, { status: "done" });
	return media;
}

/**
 * Drop zone plus a per-file progress list. Each photo: check, make the two web
 * copies and blur in the browser, upload 2560, 1200 and the original, then save
 * the row (last, so a failed upload leaves no row). Two photos at a time.
 */
export function Uploader({ projectId, onUploaded }: { projectId: string; onUploaded: (m: ImageMedia) => void }) {
	const [jobs, setJobs] = useState<Job[]>([]);
	const [over, setOver] = useState(false);
	const running = useRef(new Set<number>());
	const onUploadedRef = useRef(onUploaded);
	useEffect(() => {
		onUploadedRef.current = onUploaded;
	}, [onUploaded]);

	const update = (key: number, patch: Partial<Job>) =>
		setJobs((all) => all.map((j) => (j.key === key ? { ...j, ...patch } : j)));

	const add = (files: FileList | File[]) => {
		const added = Array.from(files).map((file): Job => {
			const problem = checkFile(file);
			return { key: nextKey++, mediaId: crypto.randomUUID(), file, status: problem ? "error" : "queued", progress: 0, error: problem ?? undefined };
		});
		setJobs((all) => [...all, ...added]);
	};

	// Start queued jobs while fewer than CONCURRENCY are running.
	useEffect(() => {
		const free = CONCURRENCY - running.current.size;
		const ready = jobs.filter((j) => j.status === "queued" && !running.current.has(j.key)).slice(0, Math.max(0, free));
		for (const job of ready) {
			running.current.add(job.key);
			void processJob(job, projectId, update)
				.then((media) => onUploadedRef.current(media))
				.catch((err: unknown) =>
					update(job.key, { status: "error", error: err instanceof Error ? err.message : "Upload failed." }),
				)
				.finally(() => {
					running.current.delete(job.key);
					setJobs((all) => [...all]); // re-run this effect to start the next one
				});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [jobs]);

	const active = jobs.some((j) => j.status !== "done" && j.status !== "error");
	const finished = jobs.filter((j) => j.status === "done" || j.status === "error").length;

	// Leaving mid-upload would lose the rest.
	useEffect(() => {
		if (!active) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		activeUploaders++;
		return () => {
			window.removeEventListener("beforeunload", warn);
			activeUploaders--;
		};
	}, [active]);

	return (
		<div className="admin-uploader">
			<label
				className="admin-dropzone"
				data-over={over || undefined}
				onDragOver={(e) => {
					if (!e.dataTransfer.types.includes("Files")) return;
					e.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={(e) => {
					if (!e.dataTransfer.files.length) return;
					e.preventDefault();
					setOver(false);
					add(e.dataTransfer.files);
				}}
			>
				<input
					type="file"
					accept="image/jpeg,image/png,image/webp"
					multiple
					className="sr-only"
					onChange={(e) => {
						if (e.target.files) add(e.target.files);
						e.target.value = "";
					}}
				/>
				<strong>Drop photos here</strong> or click to choose
				<span className="admin-hint">JPEG, PNG or WebP, up to 100 MB and 100 megapixels. Export in sRGB.</span>
			</label>

			{jobs.length > 0 && (
				<div className="admin-jobs">
					<div className="admin-jobs-head">
						<span>
							{finished} of {jobs.length} finished
						</span>
						{!active && (
							<button type="button" className="admin-link" onClick={() => setJobs([])}>
								Clear list
							</button>
						)}
					</div>
					<ul>
						{jobs.map((j) => (
							<li key={j.key} data-status={j.status}>
								<span className="admin-job-name">{j.file.name}</span>
								<span className="admin-job-status">
									{j.status === "error" ? j.error : STATUS_TEXT[j.status]}
									{j.status === "uploading" && ` ${Math.round(j.progress * 100)}%`}
								</span>
								{j.status === "error" && !checkFile(j.file) && (
									<button type="button" className="admin-link" onClick={() => update(j.key, { status: "queued", progress: 0, error: undefined })}>Retry</button>
								)}
								<progress max={1} value={j.status === "done" ? 1 : j.progress} aria-label={`${j.file.name} upload progress`} />
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
}
