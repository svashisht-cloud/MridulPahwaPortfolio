"use client";

import { useEffect, useRef, useState } from "react";
import { CONTACT_LIMITS, SHOOT_TYPES, parseContact, type ContactErrors } from "@/lib/contact";

type Status = "idle" | "sending" | "sent" | "error";

/** Cloudflare Turnstile's browser API (loaded from challenges.cloudflare.com; no npm package). */
interface Turnstile {
	render(el: HTMLElement, options: Record<string, unknown>): string;
	reset(id?: string): void;
	remove(id?: string): void;
}
declare global {
	interface Window {
		turnstile?: Turnstile;
	}
}

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Loads the Turnstile script once per page, however many times the form mounts. */
let turnstileScript: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
	if (window.turnstile) return Promise.resolve(window.turnstile);
	turnstileScript ??= new Promise<Turnstile>((resolve, reject) => {
		const script = document.createElement("script");
		script.src = TURNSTILE_SRC;
		script.async = true;
		script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")));
		script.onerror = () => {
			turnstileScript = null;
			reject(new Error("turnstile failed to load"));
		};
		document.head.appendChild(script);
	});
	return turnstileScript;
}

export function ContactForm() {
	const [status, setStatus] = useState<Status>("idle");
	const [errors, setErrors] = useState<ContactErrors>({});
	const [serverError, setServerError] = useState("");
	const [available, setAvailable] = useState<boolean | null>(null);
	const [siteKey, setSiteKey] = useState("");
	const [token, setToken] = useState("");
	const [widgetError, setWidgetError] = useState(false);
	const widgetEl = useRef<HTMLDivElement>(null);
	const widgetId = useRef<string | null>(null);
	const startedAt = useRef(0);

	useEffect(() => {
		const controller = new AbortController();
		fetch("/api/contact", { signal: controller.signal, cache: "no-store" })
			.then(async (res) => {
				const body = res.ok ? ((await res.json()) as { available?: unknown; turnstileSiteKey?: unknown }) : {};
				const key = typeof body.turnstileSiteKey === "string" ? body.turnstileSiteKey : "";
				setSiteKey(key);
				setAvailable(body.available === true && key !== "");
			})
			.catch(() => { if (!controller.signal.aborted) setAvailable(false); });
		return () => controller.abort();
	}, []);

	// The form is on screen: note the time (fill-time check) and draw the Turnstile widget.
	const showForm = available === true && status !== "sent";
	useEffect(() => {
		if (!showForm || !siteKey) return;
		startedAt.current = Date.now();
		let cancelled = false;
		loadTurnstile()
			.then((ts) => {
				if (cancelled || !widgetEl.current || widgetId.current) return;
				widgetId.current = ts.render(widgetEl.current, {
					sitekey: siteKey,
					action: "contact",
					theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
					callback: (t: string) => { setToken(t); setWidgetError(false); },
					"expired-callback": () => setToken(""),
					"error-callback": () => { setToken(""); setWidgetError(true); },
				});
			})
			.catch(() => { if (!cancelled) setWidgetError(true); });
		return () => {
			cancelled = true;
			if (widgetId.current) window.turnstile?.remove(widgetId.current);
			widgetId.current = null;
		};
	}, [showForm, siteKey]);

	/** Tokens work once: get a fresh one after any failed send. */
	function resetTurnstile() {
		setToken("");
		if (widgetId.current) window.turnstile?.reset(widgetId.current);
	}

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const raw = Object.fromEntries(new FormData(form));
		const { errors } = parseContact(raw);
		setErrors(errors);
		const firstBad = Object.keys(errors)[0];
		if (firstBad) {
			// Focus by name: aria-invalid isn't rendered yet at this point.
			(form.elements.namedItem(firstBad) as HTMLElement | null)?.focus();
			return;
		}
		if (!token) {
			setServerError("Please wait a moment while we check you're not a bot, then send again.");
			return;
		}
		setStatus("sending");
		setServerError("");
		try {
			const res = await fetch("/api/contact", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ...raw, startedAt: startedAt.current, turnstileToken: token }),
			});
			const body = (await res.json().catch(() => ({}))) as { ok?: boolean; errors?: ContactErrors; error?: string };
			// Only the server's own "ok" counts: a login page or proxy can answer 200 too.
			if (res.ok && body.ok === true) {
				setStatus("sent");
				form.reset();
				return;
			}
			if (body.errors) setErrors(body.errors);
			setServerError(body.error ?? "Something went wrong. Please try WhatsApp or email instead.");
			setStatus("error");
			resetTurnstile();
		} catch {
			setServerError("Couldn't reach the server. Please check your connection, or use WhatsApp.");
			setStatus("error");
			resetTurnstile();
		}
	}

	if (available === null) return <p role="status">Checking form availability…</p>;
	if (!available) return <p>The enquiry form is currently unavailable.</p>;
	if (status === "sent") {
		return (
			<p className="contact-form__done" role="status">
				Thank you. Your message is on its way, and I&apos;ll get back to you soon.
			</p>
		);
	}

	const field = (name: keyof ContactErrors) => ({
		name,
		id: `cf-${name}`,
		"aria-invalid": errors[name] ? true : undefined,
		"aria-describedby": errors[name] ? `cf-${name}-err` : undefined,
	});
	const err = (name: keyof ContactErrors) =>
		errors[name] ? (
			<span id={`cf-${name}-err`} className="contact-form__err">
				{errors[name]}
			</span>
		) : null;

	return (
		<form className="contact-form" onSubmit={onSubmit} noValidate>
			<div className="contact-form__row">
				<label htmlFor="cf-name">
					Name
					<input {...field("name")} type="text" autoComplete="name" maxLength={CONTACT_LIMITS.name} required />
					{err("name")}
				</label>
				<label htmlFor="cf-email">
					Email
					<input {...field("email")} type="email" autoComplete="email" maxLength={CONTACT_LIMITS.email} required />
					{err("email")}
				</label>
			</div>
			<div className="contact-form__row">
				<label htmlFor="cf-phone">
					Phone <span className="contact-form__opt">(optional)</span>
					<input {...field("phone")} type="tel" autoComplete="tel" maxLength={CONTACT_LIMITS.phone} />
					{err("phone")}
				</label>
				<label htmlFor="cf-shootType">
					Type of shoot <span className="contact-form__opt">(optional)</span>
					<select {...field("shootType")} defaultValue="">
						<option value="">Choose…</option>
						{SHOOT_TYPES.map((t) => (
							<option key={t}>{t}</option>
						))}
					</select>
					{err("shootType")}
				</label>
			</div>
			<label htmlFor="cf-message">
				Tell me about your project
				<textarea {...field("message")} rows={6} maxLength={CONTACT_LIMITS.message} required />
				{err("message")}
			</label>
			{/* Honeypot: hidden from people, filled in by bots. */}
			<div className="contact-form__hp" aria-hidden="true">
				<label htmlFor="cf-website">
					Website
					<input id="cf-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
				</label>
			</div>
			{/* Cloudflare Turnstile: usually invisible work, sometimes a checkbox. */}
			<div ref={widgetEl} className="contact-form__turnstile" />
			{widgetError && (
				<p className="contact-form__err" role="alert">
					The spam check couldn&apos;t load. Please reload the page, or use WhatsApp or email.
				</p>
			)}
			{serverError && (
				<p className="contact-form__err" role="alert">
					{serverError}
				</p>
			)}
			<button type="submit" className="btn btn--dark" disabled={status === "sending"}>
				{status === "sending" ? "Sending…" : "Send message"}
			</button>
		</form>
	);
}
