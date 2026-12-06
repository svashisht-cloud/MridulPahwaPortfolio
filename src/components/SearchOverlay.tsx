"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchEntry } from "@/lib/projects";
import { searchProjects } from "@/lib/search";
import { useSmoothScroll } from "./SmoothScroll";

/** Full-screen project search. Runs entirely in the browser on a tiny static index. */
export function SearchOverlay({ open, onClose, index }: { open: boolean; onClose: () => void; index: SearchEntry[] }) {
	const [query, setQuery] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const { stop, start } = useSmoothScroll();
	const results = useMemo(() => searchProjects(index, query), [index, query]);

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
					{query.trim() && results.length === 0 && <li className="search-overlay__empty">No projects match “{query.trim()}”.</li>}
				</ul>
			</div>
		</div>
	);
}
