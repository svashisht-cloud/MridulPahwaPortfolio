"use client";

import { useEffect, useRef } from "react";

interface Props {
	open: boolean;
	title: string;
	message: string;
	confirmLabel?: string;
	busy?: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

/** A modal confirm built on <dialog> (never window.confirm). Esc cancels. */
export function ConfirmDialog({ open, title, message, confirmLabel = "Delete", busy = false, onConfirm, onCancel }: Props) {
	const ref = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const d = ref.current;
		if (!d) return;
		if (open && !d.open) d.showModal();
		if (!open && d.open) d.close();
	}, [open]);

	return (
		<dialog
			ref={ref}
			className="admin-dialog"
			onCancel={(e) => {
				e.preventDefault();
				if (!busy) onCancel();
			}}
		>
			<h2>{title}</h2>
			<p>{message}</p>
			<div className="admin-dialog-actions">
				<button type="button" className="admin-btn" onClick={onCancel} disabled={busy}>
					Cancel
				</button>
				<button type="button" className="admin-btn admin-btn-danger" onClick={onConfirm} disabled={busy}>
					{busy ? "Working…" : confirmLabel}
				</button>
			</div>
		</dialog>
	);
}
