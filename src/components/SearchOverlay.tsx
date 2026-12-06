"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchProjects } from "@/lib/search";
import type { SearchEntry } from "@/lib/types";
import { useSmoothScroll } from "./SmoothScroll";

/** The index is a cached static route; fetched once per page load, on first open. */
let indexPromise: Promise<SearchEntry[]> | null = null;
function loadIndex(): Promise<SearchEntry[]> {
	indexPromise ??= fetch("/search-index.json")
		.then((r) => (r.ok ? (r.json() as Promise<SearchEntry[]>) : Promise.reject(new Error(String(r.status)))))
		.catch((e) => {
			indexPromise = null; // allow a retry on the next open
			throw e;
		});
	return indexPromise;
}

/** Full-screen project search. Runs entirely in the browser on a tiny cached index. */
export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
	const [query, setQuery] = useState("");
	const [index, setIndex] = useState<SearchEntry[] | null>(null);
	const [failed, setFailed] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const { stop, start } = useSmoothScroll();
	const results = useMemo(() => searchProjects(index ?? [], query), [index, query]);

	useEffect(() => {
		if (!open || index) return;
		let live = true;
		loadIndex().then(
			(entries) => live && (setIndex(entries), setFailed(false)),
			() => live && setFailed(true),
		);
		return () => {
			live = false;
		};
	}, [open, index]);

	useEffect(() => {
		if (!open) return;
		stop();
		inputRef.current?.focus();
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		window.addEventListener("keydown", onKey);
		return () => {
			start();
			window.removeEventListener("keydown", onKey);
		};
	}, [open, onClose, stop, start]);

	if (!open) return null;

	return (
		<div className="search-overlay" role="dialog" aria-modal="true" aria-label="Search projects" data-lenis-prevent>
			<button type="button" className="search-overlay__close" onClick={onClose}>
				Close
			</button>
			<div className="search-overlay__inner">
				<label htmlFor="site-search" className="sr-only">
					Search projects
				</label>
				<input
					ref={inputRef}
					id="site-search"
					type="search"
					autoComplete="off"
					placeholder="Search projects"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					className="search-overlay__input"
				/>
				<ul className="search-overlay__results" aria-live="polite">
					{results.map((r) => (
						<li key={r.slug}>
							<Link href={`/work/${r.slug}`} onClick={onClose}>
								<span className="search-overlay__title">{r.title}</span>
								{r.category && <span className="search-overlay__cat">{r.category}</span>}
							</Link>
						</li>
					))}
					{query.trim() && failed && <li className="search-overlay__empty">Search is unavailable right now.</li>}
					{query.trim() && !failed && !index && <li className="search-overlay__empty">Loading…</li>}
					{query.trim() && index && results.length === 0 && <li className="search-overlay__empty">No projects match “{query.trim()}”.</li>}
				</ul>
			</div>
		</div>
	);
}
