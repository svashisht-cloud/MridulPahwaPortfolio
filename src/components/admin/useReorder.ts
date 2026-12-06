"use client";

import { useState } from "react";

/**
 * Drag-to-reorder for a list, with native HTML5 drag and drop (no library).
 * The list reorders live while dragging; `onCommit` gets the new id order on
 * drop if it changed. `move()` backs the up/down buttons (keyboard and touch).
 */
export function useReorder<T extends { id: string }>(items: T[], onCommit: (ids: string[]) => void) {
	const [dragging, setDragging] = useState<string | null>(null);
	const [preview, setPreview] = useState<T[] | null>(null);

	const list = preview ?? items;

	const commit = (next: T[]) => {
		const ids = next.map((i) => i.id);
		if (ids.join() !== items.map((i) => i.id).join()) onCommit(ids);
	};

	const itemProps = (id: string) => ({
		draggable: true,
		"data-dragging": dragging === id || undefined,
		onDragStart: (e: React.DragEvent) => {
			e.dataTransfer.effectAllowed = "move";
			e.dataTransfer.setData("text/plain", id);
			setDragging(id);
			setPreview(items);
		},
		onDragOver: (e: React.DragEvent) => {
			if (!dragging || dragging === id) return;
			e.preventDefault();
			setPreview((current) => {
				const base = current ?? items;
				const from = base.findIndex((i) => i.id === dragging);
				const to = base.findIndex((i) => i.id === id);
				if (from === -1 || to === -1 || from === to) return base;
				const next = [...base];
				const [moved] = next.splice(from, 1);
				next.splice(to, 0, moved);
				return next;
			});
		},
		onDrop: (e: React.DragEvent) => e.preventDefault(),
		onDragEnd: () => {
			if (preview) commit(preview);
			setDragging(null);
			setPreview(null);
		},
	});

	const move = (id: string, delta: -1 | 1) => {
		const from = items.findIndex((i) => i.id === id);
		const to = from + delta;
		if (from === -1 || to < 0 || to >= items.length) return;
		const next = [...items];
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		commit(next);
	};

	return { list, itemProps, move };
}
