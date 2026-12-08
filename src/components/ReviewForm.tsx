"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/MediaImage";
import { useSmoothScroll } from "@/components/SmoothScroll";
import { BrushText } from "@/components/home/BrushText";
import { PillButton } from "@/components/home/PillButton";
import { EVENT_TYPES, REVIEW_LIMITS, parseReview } from "@/lib/reviews";
import type { ProjectCard } from "@/lib/types";

type Status = "idle" | "sending" | "sent" | "error";
type Errors = Record<string, string>;

/**
 * The customer review form (/review and /review/<code>). Checked here and again
 * in the Worker with the same `parseReview()`. Reviews wait for Mridul's
 * approval before they show anywhere.
 */
export function ReviewForm({
	code,
	googleReviewUrl,
	instagramUrl,
	projects = [],
}: {
	code?: string;
	googleReviewUrl?: string;
	instagramUrl?: string;
	/** Shown after sending, as "while you're here". */
	projects?: ProjectCard[];
}) {
	const [status, setStatus] = useState<Status>("idle");
	const [errors, setErrors] = useState<Errors>({});
	const [serverError, setServerError] = useState("");
	const [rating, setRating] = useState(0);
	const [hover, setHover] = useState(0);
	const [length, setLength] = useState(0);
	const startedAt = useRef(0);
	const { scrollTo } = useSmoothScroll();

	useEffect(() => {
		startedAt.current = Date.now();
	}, []);

	async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const fd = Object.fromEntries(new FormData(form));
		const raw = { ...fd, rating: rating || null, consent: fd.consent === "on", code: code ?? null, startedAt: startedAt.current };
		const { errors } = parseReview(raw);
		setErrors(errors);
		const firstBad = Object.keys(errors)[0];
		if (firstBad) {
			(form.elements.namedItem(firstBad) as HTMLElement | null)?.focus();
			return;
		}
		setStatus("sending");
		setServerError("");
		try {
			const res = await fetch("/api/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(raw) });
			const body = (await res.json().catch(() => ({}))) as { ok?: boolean; errors?: Errors; error?: string };
			// Only the server's own "ok" counts: a login page or proxy can answer 200 too.
			if (res.ok && body.ok === true) {
				setStatus("sent");
				// The intro hides (CSS) and the thank-you takes the page: start it from the top.
				scrollTo(0);
				return;
			}
			if (body.errors) setErrors(body.errors);
			setServerError(body.error ?? "Something went wrong. Please try again.");
			setStatus("error");
		} catch {
			setServerError("Couldn't reach the server. Please check your connection and try again.");
			setStatus("error");
		}
	}

	if (status === "sent") return <ThankYou googleReviewUrl={googleReviewUrl} instagramUrl={instagramUrl} projects={projects} />;

	const field = (name: string) => ({
		name,
		id: `rf-${name}`,
		"aria-invalid": errors[name] ? true : undefined,
		"aria-describedby": errors[name] ? `rf-${name}-err` : undefined,
	});
	const err = (name: string) =>
		errors[name] ? (
			<span id={`rf-${name}-err`} className="contact-form__err">
				{errors[name]}
			</span>
		) : null;
	const shown = hover || rating;

	return (
		<form className="contact-form review-form" onSubmit={onSubmit} noValidate>
			<fieldset className="review-stars" onMouseLeave={() => setHover(0)}>
				<legend>How was it overall?</legend>
				<div className="review-stars__row" role="radiogroup" aria-label="Rating out of 5">
					{[1, 2, 3, 4, 5].map((n) => (
						<label key={n} className="review-stars__star" data-on={n <= shown ? "" : undefined} onMouseEnter={() => setHover(n)}>
							<input type="radio" name="rating-choice" value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`} />
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
							</svg>
						</label>
					))}
				</div>
				{err("rating")}
			</fieldset>

			<label htmlFor="rf-body">
				Your review
				<textarea
					{...field("body")}
					rows={6}
					maxLength={REVIEW_LIMITS.bodyMax}
					required
					placeholder="What was it like working together? What do you love about the photos or film?"
					onChange={(e) => setLength(e.target.value.length)}
				/>
				<span className="review-form__count" aria-live="polite">
					{length}/{REVIEW_LIMITS.bodyMax}
				</span>
				{err("body")}
			</label>

			<div className="contact-form__row">
				<label htmlFor="rf-name">
					Your name(s)
					<input {...field("name")} type="text" autoComplete="name" maxLength={REVIEW_LIMITS.name} required placeholder="e.g. Aanya & Kabir" />
					{err("name")}
				</label>
				<label htmlFor="rf-event">
					What did we shoot? <span className="contact-form__opt">(optional)</span>
					<input {...field("event")} type="text" list="rf-event-types" maxLength={REVIEW_LIMITS.event} />
					<datalist id="rf-event-types">
						{EVENT_TYPES.map((t) => (
							<option key={t} value={t} />
						))}
					</datalist>
					{err("event")}
				</label>
			</div>
			<div className="contact-form__row">
				<label htmlFor="rf-city">
					City <span className="contact-form__opt">(optional)</span>
					<input {...field("city")} type="text" autoComplete="address-level2" maxLength={REVIEW_LIMITS.city} />
					{err("city")}
				</label>
				<label htmlFor="rf-email">
					Email <span className="contact-form__opt">(optional, only Mridul sees it)</span>
					<input {...field("email")} type="email" autoComplete="email" maxLength={REVIEW_LIMITS.email} />
					{err("email")}
				</label>
			</div>

			<label className="review-form__consent">
				<input type="checkbox" name="consent" defaultChecked />
				<span>Mridul may show my review and first name(s) on his website.</span>
			</label>

			{/* Honeypot: hidden from people, filled in by bots. */}
			<div className="contact-form__hp" aria-hidden="true">
				<label htmlFor="rf-website">
					Website
					<input id="rf-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
				</label>
			</div>
			{serverError && (
				<p className="contact-form__err" role="alert">
					{serverError}
				</p>
			)}
			<button type="submit" className="btn btn--dark" disabled={status === "sending"}>
				{status === "sending" ? "Sending…" : "Send review"}
			</button>
		</form>
	);
}

/**
 * After sending: the page's intro hides (CSS, `:has(.review-thanks)`) and this
 * takes its place: a big thank-you, an optional Google nudge, a few projects
 * to browse, and ways to keep looking around.
 */
function ThankYou({ googleReviewUrl, instagramUrl, projects }: { googleReviewUrl?: string; instagramUrl?: string; projects: ProjectCard[] }) {
	return (
		<div className="review-thanks" role="status">
			<p className="review-page__kicker">Review received</p>
			<h1 className="review-thanks__title">
				<BrushText text="Thank you, *truly*." />
			</h1>
			<p className="review-thanks__lede">
				Your words mean a lot. I read every single one, and yours will be on the site soon. It&apos;s people like you who make this work worth doing.
			</p>
			{googleReviewUrl && (
				<p className="review-thanks__google">
					Got one more minute?{" "}
					<a href={googleReviewUrl} target="_blank" rel="noopener noreferrer">
						Paste the same words on Google ↗
					</a>{" "}
					It helps people nearby find me.
				</p>
			)}
			{projects.length > 0 && (
				<section className="review-thanks__work" aria-labelledby="review-thanks-work">
					<h2 id="review-thanks-work" className="review-page__kicker">
						While you&apos;re here
					</h2>
					<ul className="review-thanks__grid">
						{projects.map((p) => (
							<li key={p.id}>
								<Link href={`/work/${p.slug}`} className="review-thanks__card" data-cursor="view">
									<span className="review-thanks__photo">
										{p.cover && <MediaImage media={p.cover} sizes="(min-width: 900px) 300px, 50vw" className="review-thanks__img" alt="" />}
									</span>
									<span className="review-thanks__name">{p.title}</span>
									{p.category && <span className="review-thanks__cat">{p.category.name}</span>}
								</Link>
							</li>
						))}
					</ul>
				</section>
			)}
			<div className="review-thanks__ctas">
				<PillButton href="/work">See all the work</PillButton>
				<PillButton href="/reviews" tone="accent">
					Read other reviews
				</PillButton>
				{instagramUrl && (
					<a className="review-thanks__ig" href={instagramUrl} target="_blank" rel="noopener noreferrer">
						Follow along on Instagram ↗
					</a>
				)}
			</div>
		</div>
	);
}
