"use client";

import { useEffect, useState } from "react";
import { SETTINGS_LIMITS, SOCIAL_PRESETS, slugify } from "@/lib/admin/validate";
import { imageUrl } from "@/lib/images";
import { MRIDUL_PHOTO, whatsappUrl } from "@/lib/site-config";
import { visibleServices } from "@/lib/services";
import type {
	AboutContent,
	AboutPhoto,
	Category,
	CursorStyle,
	ImageMedia,
	ServiceItem,
	Settings,
	SocialLink,
	StripWord,
	TrustedContent,
	TrustedItem,
} from "@/lib/types";
import { ApiError, api } from "./api";
import { uploadLogo } from "./logo";
import { PhotoPicker } from "./PhotoPicker";

interface Loaded {
	settings: Settings;
	photos: Record<string, ImageMedia>;
	categories: Category[];
}

/** Saves and returns the settings as stored (the server tidies values, e.g. the WhatsApp number). */
type Save = (body: Partial<Settings>) => Promise<Settings>;

/** Loads the settings (with the photos chosen for services and the categories) and saves partial patches. */
function useSettings() {
	const [data, setData] = useState<Loaded | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);

	useEffect(() => {
		api<Loaded>("/settings")
			.then(setData)
			.catch((err) => setLoadError(err instanceof Error ? err.message : "Couldn't load the settings."));
	}, []);

	const save: Save = async (body) => {
		const r = await api<{ settings: Settings; photos: Record<string, ImageMedia> }>("/settings", { method: "PUT", body });
		setData((d) => (d ? { ...d, settings: r.settings, photos: r.photos } : d));
		return r.settings;
	};

	const status = loadError ? (
		<p className="admin-message" data-kind="error">
			{loadError}
		</p>
	) : !data ? (
		<p className="admin-loading">Loading…</p>
	) : null;

	return { data, save, status };
}

/**
 * The Services tab: what Mridul offers (the `services` setting), shown on
 * /services, in the home band and in the menu's links. Saves like a settings card.
 */
export function ServicesEditor() {
	const { data, save, status } = useSettings();
	if (!data) return status;
	return (
		<div className="admin-settings">
			<div className="admin-editor-head">
				<h1>Services</h1>
				<p className="admin-hint">What you offer, on the Services page and in the moving band on the home page. Changes show within a few seconds of saving.</p>
			</div>
			<ServicesCard services={data.settings.services} photos={data.photos} categories={data.categories} save={save} />
		</div>
	);
}

/**
 * Under the Home page tab: the header's name and tagline, and the moving band
 * of words under the intro. Both are settings cards (the header is on every page).
 */
export function HomeTextCards() {
	const { data, save, status } = useSettings();
	if (!data) return status;
	return (
		<>
			<HeaderCard settings={data.settings} save={save} />
			<StripCard strip={data.settings.strip} services={data.settings.services} save={save} />
		</>
	);
}

/**
 * Site settings: contact details, social links, your photo, the About page,
 * Trusted by and the cursor. Each card saves on its own; a save re-renders
 * every public page on its next visit (they all show the header, footer or menu).
 */
export function SettingsEditor() {
	const { data, save, status } = useSettings();
	if (!data) return status;

	return (
		<div className="admin-settings">
			<div className="admin-editor-head">
				<h1>Site settings</h1>
				<p className="admin-hint">Changes show on the site within a few seconds of saving.</p>
			</div>
			<ContactCard settings={data.settings} save={save} />
			<SocialsCard socials={data.settings.socials} save={save} />
			<AboutPhotoCard photo={data.settings.aboutPhoto} save={save} />
			<AboutCard about={data.settings.about} save={save} />
			<TrustedCard trusted={data.settings.trusted} save={save} />
			<CursorCard cursor={data.settings.cursor} save={save} />
		</div>
	);
}

/** One card with a Save button and a status line. `run` returns the body to save. */
function Card({
	title,
	hint,
	dirty,
	onSave,
	onReset,
	children,
}: {
	title: string;
	hint?: string;
	dirty: boolean;
	onSave: () => Promise<void>;
	onReset: () => void;
	children: React.ReactNode;
}) {
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	return (
		<section className="admin-panel">
			<h2>{title}</h2>
			{hint && <p className="admin-hint admin-card-hint">{hint}</p>}
			<form
				className="admin-form"
				onSubmit={async (e) => {
					e.preventDefault();
					setBusy(true);
					setMessage(null);
					try {
						await onSave();
						setMessage({ kind: "ok", text: "Saved. The site updates on the next visit." });
					} catch (err) {
						setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't save." });
					} finally {
						setBusy(false);
					}
				}}
			>
				{children}
				<div className="admin-row">
					<button type="submit" className="admin-btn admin-btn-primary" disabled={busy || !dirty}>
						{busy ? "Saving…" : "Save"}
					</button>
					{dirty && !busy && (
						<button type="button" className="admin-link" onClick={onReset}>
							Discard changes
						</button>
					)}
					{message && (
						<span className="admin-inline-status" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
							{message.text}
						</span>
					)}
				</div>
			</form>
		</section>
	);
}

const DEFAULT_ABOUT_PHOTO: AboutPhoto = { r2Key: MRIDUL_PHOTO.r2Key, width: MRIDUL_PHOTO.width, height: MRIDUL_PHOTO.height, focusX: 42, focusY: 38 };

/**
 * Mridul's photo on About and the home "It's me" section: upload a new one or
 * pick an uploaded photo, then click it to set where the crops centre (the
 * site crops it tall on wide screens and wide on phones; both are previewed).
 */
function AboutPhotoCard({ photo, save }: { photo: AboutPhoto | null; save: Save }) {
	const [form, setForm] = useState<AboutPhoto | null>(photo);
	const [picker, setPicker] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [uploadError, setUploadError] = useState<string | null>(null);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(form) !== JSON.stringify(photo);
	const shown = form ?? DEFAULT_ABOUT_PHOTO;
	const src = imageUrl(shown.r2Key, 1200);

	async function upload(file: File | undefined) {
		if (!file) return;
		setUploadError(null);
		setUploading(true);
		try {
			const img = await uploadLogo(file);
			setForm({ ...img, focusX: 50, focusY: 40 });
		} catch (err) {
			setUploadError(err instanceof Error ? err.message : "The photo couldn't be uploaded.");
		} finally {
			setUploading(false);
		}
	}

	const setFocus = (e: React.MouseEvent<HTMLButtonElement>) => {
		const r = e.currentTarget.querySelector("img")!.getBoundingClientRect();
		const x = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
		const y = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)));
		setForm({ ...shown, focusX: x, focusY: y });
	};

	return (
		<Card
			title="Your photo"
			hint="Shown on the About page and in the “Hey! It's me” section on the home page. Click the photo to set what the crops centre on."
			dirty={dirty}
			onReset={() => setForm(photo)}
			onSave={() => run(() => save({ aboutPhoto: form }), (s) => setForm(s.aboutPhoto))}
		>
			<div className="admin-about-photo">
				<button type="button" className="admin-about-photo-full" onClick={setFocus} aria-label="Set the focus point: click where the crops should centre">
					<img src={src} width={shown.width} height={shown.height} alt="" />
					<span className="admin-focus-dot" style={{ left: `${shown.focusX}%`, top: `${shown.focusY}%` }} aria-hidden="true" />
				</button>
				<div className="admin-about-photo-crops">
					<figure>
						<div className="admin-crop admin-crop-tall">
							<img src={src} width={shown.width} height={shown.height} alt="" style={{ objectPosition: `${shown.focusX}% ${shown.focusY}%` }} />
						</div>
						<figcaption className="admin-hint">Wide screens</figcaption>
					</figure>
					<figure>
						<div className="admin-crop admin-crop-wide">
							<img src={src} width={shown.width} height={shown.height} alt="" style={{ objectPosition: `${shown.focusX}% ${shown.focusY}%` }} />
						</div>
						<figcaption className="admin-hint">Phones</figcaption>
					</figure>
				</div>
			</div>
			<div className="admin-row">
				<label className="admin-btn">
					{uploading ? "Uploading…" : "Upload a photo"}
					<input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading} onChange={(e) => upload(e.target.files?.[0])} />
				</label>
				<button type="button" className="admin-btn" onClick={() => setPicker(true)}>
					Choose from your photos
				</button>
				{form && (
					<button type="button" className="admin-link" onClick={() => setForm(null)}>
						Use the original photo
					</button>
				)}
			</div>
			{uploadError && <p className="admin-message" data-kind="error">{uploadError}</p>}
			{errors.aboutPhoto && <p className="admin-message" data-kind="error">{errors.aboutPhoto}</p>}
			<PhotoPicker
				open={picker}
				title="Choose your photo"
				onClose={() => setPicker(false)}
				onPick={(m) => {
					setForm({ r2Key: m.r2Key, width: m.width, height: m.height, focusX: 50, focusY: 40 });
					setPicker(false);
				}}
			/>
		</Card>
	);
}

/** Runs a save and lifts field errors out of an ApiError. */
function useFieldErrors() {
	const [errors, setErrors] = useState<Record<string, string>>({});
	const run = async <T,>(fn: () => Promise<T>, then?: (r: T) => void) => {
		setErrors({});
		try {
			const r = await fn();
			then?.(r);
		} catch (err) {
			if (err instanceof ApiError) setErrors(err.errors);
			throw err;
		}
	};
	return { errors, run };
}

const Err = ({ text }: { text?: string }) => (text ? <em>{text}</em> : null);

function MoveButtons({ index, count, onMove, onRemove }: { index: number; count: number; onMove: (to: number) => void; onRemove: () => void }) {
	return (
		<span className="admin-row admin-move">
			<button type="button" className="admin-icon-btn" aria-label="Move up" disabled={index === 0} onClick={() => onMove(index - 1)}>
				↑
			</button>
			<button type="button" className="admin-icon-btn" aria-label="Move down" disabled={index === count - 1} onClick={() => onMove(index + 1)}>
				↓
			</button>
			<button type="button" className="admin-link admin-link-danger" onClick={onRemove}>
				Remove
			</button>
		</span>
	);
}

function move<T>(list: T[], from: number, to: number): T[] {
	const next = [...list];
	const [x] = next.splice(from, 1);
	next.splice(to, 0, x);
	return next;
}

// ---------- header ----------

function HeaderCard({ settings, save }: { settings: Settings; save: Save }) {
	const initial = { siteName: settings.siteName, tagline: settings.tagline };
	const [form, setForm] = useState(initial);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(form) !== JSON.stringify(initial);
	return (
		<Card
			title="Header"
			hint="The name at the top of every page (also in the footer) and the line under it."
			dirty={dirty}
			onReset={() => setForm(initial)}
			onSave={() => run(() => save(form), (s) => setForm({ siteName: s.siteName, tagline: s.tagline }))}
		>
			<div className="admin-grid-2">
				<label className="admin-field">
					<span>Name</span>
					<input type="text" value={form.siteName} maxLength={40} onChange={(e) => setForm({ ...form, siteName: e.target.value })} />
					<small className="admin-hint">Also the big signature at the bottom of every page.</small>
					<Err text={errors.siteName} />
				</label>
				<label className="admin-field">
					<span>Line under the name</span>
					<input
						type="text"
						value={form.tagline}
						maxLength={60}
						placeholder="Event & Wedding Photographer"
						onChange={(e) => setForm({ ...form, tagline: e.target.value })}
					/>
					<small className="admin-hint">Leave empty to show only the name.</small>
				</label>
			</div>
		</Card>
	);
}

// ---------- services band ----------

function StripCard({ strip, services, save }: { strip: StripWord[] | null; services: ServiceItem[]; save: Save }) {
	const [list, setList] = useState<StripWord[] | null>(strip);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(list) !== JSON.stringify(strip);
	const shown = visibleServices(services);
	const update = (i: number, p: Partial<StripWord>) => setList((l) => l && l.map((x, j) => (j === i ? { ...x, ...p } : x)));

	return (
		<Card
			title="Moving band of words"
			hint="The band that scrolls across the home page under the intro. A word linked to a service takes visitors to it on the Services page."
			dirty={dirty}
			onReset={() => setList(strip)}
			onSave={() => run(() => save({ strip: list }), (s) => setList(s.strip))}
		>
			{list === null ? (
				<>
					<p className="admin-hint">
						Automatic: one word per service ({shown.map((s) => s.name).join(", ") || "none shown"}). It follows the Services tab.
					</p>
					<span className="admin-row">
						<button type="button" className="admin-btn" onClick={() => setList(shown.map((s) => ({ text: s.name, serviceId: s.id })))}>
							Write my own words
						</button>
					</span>
				</>
			) : (
				<>
					{list.length === 0 && <p className="admin-hint">No words: the band is hidden.</p>}
					{list.map((w, i) => (
						<div className="admin-row admin-social-row" key={i}>
							<input type="text" placeholder="Weddings" aria-label="Word" value={w.text} maxLength={40} onChange={(e) => update(i, { text: e.target.value })} />
							<select value={w.serviceId ?? ""} aria-label="Links to" onChange={(e) => update(i, { serviceId: e.target.value || null })}>
								<option value="">No link</option>
								{shown.map((s) => (
									<option key={s.id} value={s.id}>
										Links to: {s.name}
									</option>
								))}
							</select>
							<MoveButtons
								index={i}
								count={list.length}
								onMove={(to) => setList(move(list, i, to))}
								onRemove={() => setList(list.filter((_, j) => j !== i))}
							/>
							<Err text={errors[`strip.${i}.text`]} />
						</div>
					))}
					<Err text={errors.strip} />
					<span className="admin-row">
						{list.length < SETTINGS_LIMITS.strip && (
							<button type="button" className="admin-link" onClick={() => setList([...list, { text: "", serviceId: null }])}>
								+ Add a word
							</button>
						)}
						<button type="button" className="admin-link" onClick={() => setList(null)}>
							Go back to automatic (from the services)
						</button>
					</span>
				</>
			)}
		</Card>
	);
}

// ---------- cursor ----------

/** The cursor choices, each with a tiny drawing of how it looks. */
const CURSORS: { id: CursorStyle; name: string; text: string }[] = [
	{ id: "viewfinder", name: "Viewfinder", text: "A camera's focus frame: a circle on the pointer with corner brackets that follow. The brackets lock on over links and projects." },
	{ id: "crosshair", name: "Crosshair", text: "Two thin lines across the screen with a coordinate readout. Shows the link's name over links and projects." },
	{ id: "ring", name: "Dot & ring", text: "A small dot with a ring that trails it. The ring grows and shows a word over links and projects." },
	{ id: "blob", name: "Blob", text: "One soft disc that inverts what's under it, and grows into a label over links." },
	{ id: "classic", name: "Classic", text: "The visitor's normal arrow and hand. Buttons still lean toward the pointer." },
];

function CursorCard({ cursor, save }: { cursor: CursorStyle; save: Save }) {
	const [value, setValue] = useState(cursor);
	const { errors, run } = useFieldErrors();
	return (
		<Card
			title="Cursor"
			hint="How the mouse pointer looks on the public site (computers only; phones and visitors who turn off motion always get the normal one)."
			dirty={value !== cursor}
			onReset={() => setValue(cursor)}
			onSave={() => run(() => save({ cursor: value }), (s) => setValue(s.cursor))}
		>
			<div className="admin-cursor-grid" role="radiogroup" aria-label="Cursor style">
				{CURSORS.map((c) => (
					<label key={c.id} className="admin-cursor-option" data-on={value === c.id ? "" : undefined}>
						<input type="radio" name="cursor" value={c.id} checked={value === c.id} onChange={() => setValue(c.id)} />
						<span className="admin-cursor-demo" data-style={c.id} aria-hidden="true">
							<i />
							<b />
						</span>
						<strong>{c.name}</strong>
						<small>{c.text}</small>
					</label>
				))}
			</div>
			<Err text={errors.cursor} />
		</Card>
	);
}

// ---------- contact ----------

function ContactCard({ settings, save }: { settings: Settings; save: Save }) {
	const toForm = (s: Settings) => ({ email: s.contactEmail, number: s.whatsapp.number, message: s.whatsapp.message, calendly: s.calendlyUrl });
	const initial = toForm(settings);
	const [form, setForm] = useState(initial);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(form) !== JSON.stringify(initial);
	const set = (p: Partial<typeof form>) => setForm({ ...form, ...p });
	const testLink = whatsappUrl({ number: form.number.replace(/\D/g, ""), message: form.message });

	return (
		<Card
			title="Contact"
			hint="Leave a field empty to hide it on the site."
			dirty={dirty}
			onReset={() => setForm(initial)}
			onSave={() =>
				run(() =>
					save({
						contactEmail: form.email,
						whatsapp: { number: form.number, message: form.message },
						calendlyUrl: form.calendly,
					}),
					(s) => setForm(toForm(s)),
				)
			}
		>
			<label className="admin-field">
				<span>Public contact email</span>
				<input type="text" inputMode="email" value={form.email} maxLength={200} placeholder="hello@yourdomain.com" onChange={(e) => set({ email: e.target.value })} />
				<small className="admin-hint">Shown on the site. The contact form&apos;s messages go to the inbox set up in Cloudflare, not to this address.</small>
				<Err text={errors.contactEmail} />
			</label>
			<div className="admin-grid-2">
				<label className="admin-field">
					<span>WhatsApp number</span>
					<input type="text" inputMode="tel" value={form.number} maxLength={40} placeholder="919876543210" onChange={(e) => set({ number: e.target.value })} />
					<small className="admin-hint">With country code, no + or spaces.</small>
					<Err text={errors["whatsapp.number"]} />
				</label>
				<label className="admin-field">
					<span>WhatsApp first message</span>
					<input type="text" value={form.message} maxLength={500} onChange={(e) => set({ message: e.target.value })} />
					{testLink && (
						<a className="admin-link" href={testLink} target="_blank" rel="noreferrer">
							Test the WhatsApp link ↗
						</a>
					)}
				</label>
			</div>
			<label className="admin-field">
				<span>Calendly link (Book a call)</span>
				<input type="url" value={form.calendly} maxLength={500} placeholder="https://calendly.com/your-name/intro-call" onChange={(e) => set({ calendly: e.target.value })} />
				<Err text={errors.calendlyUrl} />
			</label>
		</Card>
	);
}

// ---------- socials ----------

function SocialsCard({ socials, save }: { socials: SocialLink[]; save: Save }) {
	const [list, setList] = useState(socials);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(list) !== JSON.stringify(socials);
	const update = (i: number, p: Partial<SocialLink>) => setList(list.map((x, j) => (j === i ? { ...x, ...p } : x)));
	const unused = SOCIAL_PRESETS.find((p) => !list.some((l) => l.label === p)) ?? "";

	return (
		<Card
			title="Social links"
			hint="Shown in the header, menu and footer, in this order. Instagram, YouTube and the other listed names get their icon."
			dirty={dirty}
			onReset={() => setList(socials)}
			onSave={() => run(() => save({ socials: list }), (s) => setList(s.socials))}
		>
			{list.length === 0 && <p className="admin-hint">No links yet.</p>}
			{list.map((s, i) => {
				const preset = (SOCIAL_PRESETS as readonly string[]).includes(s.label);
				return (
					<div className="admin-row admin-social-row" key={i}>
						<select
							value={preset ? s.label : "__other"}
							aria-label="Network"
							onChange={(e) => update(i, { label: e.target.value === "__other" ? "" : e.target.value })}
						>
							{SOCIAL_PRESETS.map((p) => (
								<option key={p} value={p}>
									{p}
								</option>
							))}
							<option value="__other">Other…</option>
						</select>
						{!preset && (
							<input type="text" placeholder="Name" aria-label="Name" value={s.label} maxLength={40} onChange={(e) => update(i, { label: e.target.value })} />
						)}
						<input type="url" placeholder="https://" aria-label="Link" value={s.url} maxLength={500} onChange={(e) => update(i, { url: e.target.value })} />
						<MoveButtons index={i} count={list.length} onMove={(to) => setList(move(list, i, to))} onRemove={() => setList(list.filter((_, j) => j !== i))} />
						<Err text={errors[`socials.${i}.label`] ?? errors[`socials.${i}.url`]} />
					</div>
				);
			})}
			<Err text={errors.socials} />
			{list.length < SETTINGS_LIMITS.socials && (
				<button type="button" className="admin-link" onClick={() => setList([...list, { label: unused || "Instagram", url: "" }])}>
					+ Add a link
				</button>
			)}
		</Card>
	);
}

// ---------- trusted by ----------

function TrustedCard({ trusted, save }: { trusted: TrustedContent; save: Save }) {
	const [form, setForm] = useState(trusted);
	const [busy, setBusy] = useState<string | null>(null);
	const [uploadError, setUploadError] = useState<string | null>(null);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(form) !== JSON.stringify(trusted);
	const items = form.items;
	const setItems = (list: TrustedItem[]) => setForm({ ...form, items: list });
	const update = (i: number, p: Partial<TrustedItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));

	async function pickLogo(i: number, file: File | undefined) {
		if (!file) return;
		setUploadError(null);
		// By id, not position: rows can move or go while the logo uploads.
		const id = items[i].id;
		setBusy(id);
		try {
			const logo = await uploadLogo(file);
			setForm((f) => ({ ...f, items: f.items.map((x) => (x.id === id ? { ...x, logo } : x)) }));
		} catch (err) {
			setUploadError(err instanceof Error ? err.message : "The logo couldn't be uploaded.");
		} finally {
			setBusy(null);
		}
	}

	return (
		<Card
			title="Trusted by"
			hint="Brands, venues and planners you've worked with, shown under the reviews on the home page. A logo (PNG with a transparent background, or SVG) shows in one tone; without one, the name shows in type. More than 6 scroll slowly."
			dirty={dirty}
			onReset={() => setForm(trusted)}
			onSave={() => run(() => save({ trusted: form }), (s) => setForm(s.trusted))}
		>
			<label className="admin-field">
				<span>Heading</span>
				<input type="text" value={form.heading} maxLength={60} onChange={(e) => setForm({ ...form, heading: e.target.value })} />
			</label>
			{items.length === 0 && <p className="admin-hint">Nothing yet. The strip stays hidden until you add a name.</p>}
			{items.map((it, i) => (
				<div className="admin-row admin-trusted-row" key={it.id}>
					<div className="admin-trusted-logo" data-empty={!it.logo || undefined}>
						{it.logo ? <img src={imageUrl(it.logo.r2Key, 1200)} width={it.logo.width} height={it.logo.height} alt="" /> : <span>No logo</span>}
					</div>
					<input type="text" placeholder="Name" aria-label="Name" value={it.name} maxLength={60} onChange={(e) => update(i, { name: e.target.value })} />
					<input type="url" placeholder="https:// (optional)" aria-label="Link" value={it.url ?? ""} maxLength={500} onChange={(e) => update(i, { url: e.target.value || null })} />
					<label className="admin-link admin-file">
						{busy === it.id ? "Uploading…" : it.logo ? "Change logo" : "Upload logo"}
						<input
							type="file"
							accept="image/png,image/webp,image/jpeg,image/svg+xml"
							disabled={busy !== null}
							onChange={(e) => {
								void pickLogo(i, e.target.files?.[0]);
								e.target.value = "";
							}}
						/>
					</label>
					{it.logo && (
						<button type="button" className="admin-link" onClick={() => update(i, { logo: null })}>
							Remove logo
						</button>
					)}
					<MoveButtons index={i} count={items.length} onMove={(to) => setItems(move(items, i, to))} onRemove={() => setItems(items.filter((_, j) => j !== i))} />
					<Err text={errors[`trusted.${i}.name`] ?? errors[`trusted.${i}.url`]} />
				</div>
			))}
			{uploadError && <Err text={uploadError} />}
			<Err text={errors.trusted} />
			{items.length < SETTINGS_LIMITS.trusted && (
				<button type="button" className="admin-link" onClick={() => setItems([...items, { id: crypto.randomUUID().slice(0, 8), name: "", url: null, logo: null }])}>
					+ Add a name
				</button>
			)}
		</Card>
	);
}

// ---------- services ----------

type ServiceForm = Omit<ServiceItem, "includes"> & { includes: string };
const toServiceForm = (s: ServiceItem): ServiceForm => ({ ...s, includes: s.includes.join("\n") });

function ServicesCard({
	services,
	photos,
	categories,
	save,
}: {
	services: ServiceItem[];
	photos: Record<string, ImageMedia>;
	categories: Category[];
	save: Save;
}) {
	const initial = services.map(toServiceForm);
	const [list, setList] = useState(initial);
	const [picked, setPicked] = useState<Record<string, ImageMedia>>(photos);
	const [pickerFor, setPickerFor] = useState<number | null>(null);
	const [open, setOpen] = useState<number | null>(null);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(list) !== JSON.stringify(initial);
	const update = (i: number, p: Partial<ServiceForm>) => setList(list.map((x, j) => (j === i ? { ...x, ...p } : x)));

	return (
		<Card
			title="Your services"
			hint="Each service needs a photo. Order them with the arrows; hidden services stay saved but don't show."
			dirty={dirty}
			onReset={() => setList(initial)}
			onSave={() =>
				run(() =>
					save({
						services: list.map((s) => ({
							...s,
							includes: s.includes.split("\n").map((l) => l.trim()).filter(Boolean),
						})),
					}),
					(saved) => setList(saved.services.map(toServiceForm)),
				)
			}
		>
			<ol className="admin-services">
				{list.map((s, i) => {
					const photo = s.mediaId ? picked[s.mediaId] : undefined;
					const hasErr = Object.keys(errors).some((k) => k.startsWith(`services.${i}.`));
					return (
						<li key={i} className="admin-service" data-hidden={s.hidden || undefined}>
							<div className="admin-row admin-service-head">
								<button type="button" className="admin-service-toggle" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
									<span className="admin-service-thumb">
										{photo && <img src={imageUrl(photo.r2Key, 1200)} width={photo.width} height={photo.height} alt="" />}
									</span>
									<strong>{s.name || "New service"}</strong>
									{s.hidden && <span className="admin-status">Hidden</span>}
									{hasErr && <em className="admin-service-err">Needs fixing</em>}
								</button>
								<MoveButtons
									index={i}
									count={list.length}
									onMove={(to) => {
										setList(move(list, i, to));
										setOpen(to);
									}}
									onRemove={() => {
										setList(list.filter((_, j) => j !== i));
										setOpen(null);
									}}
								/>
							</div>
							{open === i && (
								<div className="admin-service-body">
									<div className="admin-grid-2">
										<label className="admin-field">
											<span>Name</span>
											<input type="text" value={s.name} maxLength={60} onChange={(e) => update(i, { name: e.target.value })} />
											<Err text={errors[`services.${i}.name`]} />
										</label>
										<label className="admin-field">
											<span>Price (optional)</span>
											<input type="text" value={s.price ?? ""} maxLength={60} placeholder="From ₹40,000" onChange={(e) => update(i, { price: e.target.value || null })} />
										</label>
									</div>
									<label className="admin-field">
										<span>Summary</span>
										<textarea rows={2} value={s.summary} maxLength={400} onChange={(e) => update(i, { summary: e.target.value })} />
									</label>
									<label className="admin-field">
										<span>What&apos;s included (one per line, up to {SETTINGS_LIMITS.includes})</span>
										<textarea rows={4} value={s.includes} onChange={(e) => update(i, { includes: e.target.value })} />
									</label>
									<div className="admin-grid-2">
										<label className="admin-field">
											<span>Portfolio category</span>
											<select value={s.categorySlug ?? ""} onChange={(e) => update(i, { categorySlug: e.target.value || null })}>
												<option value="">None</option>
												{categories.map((c) => (
													<option key={c.id} value={c.slug}>
														{c.name}
													</option>
												))}
											</select>
											<small className="admin-hint">Adds a &quot;See the work&quot; link.</small>
										</label>
										<div className="admin-field">
											<span>Photo (required)</span>
											<div className="admin-row">
												{photo && (
													<img className="admin-service-photo" src={imageUrl(photo.r2Key, 1200)} width={photo.width} height={photo.height} alt="" />
												)}
												<button type="button" className="admin-btn" onClick={() => setPickerFor(i)}>
													{photo ? "Change photo" : "Choose photo"}
												</button>
											</div>
											{!s.mediaId && <small className="admin-hint">Required: every service shows a photo on /services.</small>}
											<Err text={errors[`services.${i}.mediaId`]} />
										</div>
									</div>
									<label className="admin-check">
										<input type="checkbox" checked={s.hidden} onChange={(e) => update(i, { hidden: e.target.checked })} />
										Hide from the site
									</label>
								</div>
							)}
						</li>
					);
				})}
			</ol>
			<Err text={errors.services} />
			{list.length < SETTINGS_LIMITS.services && (
				<button
					type="button"
					className="admin-link"
					onClick={() => {
						const n = list.length;
						setList([
							...list,
							{ id: slugify(`service ${n + 1}`), name: "", summary: "", includes: "", categorySlug: null, mediaId: null, price: null, hidden: false },
						]);
						setOpen(n);
					}}
				>
					+ Add a service
				</button>
			)}
			<PhotoPicker
				open={pickerFor !== null}
				onClose={() => setPickerFor(null)}
				onPick={(m) => {
					if (pickerFor !== null) update(pickerFor, { mediaId: m.id });
					setPicked((p) => ({ ...p, [m.id]: m }));
					setPickerFor(null);
				}}
			/>
		</Card>
	);
}

// ---------- about ----------

interface AboutForm {
	heading: string;
	body: string;
	facts: AboutContent["facts"];
	steps: AboutContent["steps"];
}
const toAboutForm = (a: AboutContent): AboutForm => ({ heading: a.heading, body: a.body.join("\n\n"), facts: a.facts, steps: a.steps });

function AboutCard({ about, save }: { about: AboutContent; save: Save }) {
	const initial = toAboutForm(about);
	const [form, setForm] = useState(initial);
	const { errors, run } = useFieldErrors();
	const dirty = JSON.stringify(form) !== JSON.stringify(initial);
	const set = (p: Partial<AboutForm>) => setForm({ ...form, ...p });

	return (
		<Card
			title="About page"
			hint="Wrap one word in *stars* to hand-letter it, e.g. The person behind the *camera*."
			dirty={dirty}
			onReset={() => setForm(initial)}
			onSave={() =>
				run(() =>
					save({
						about: {
							heading: form.heading,
							body: form.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
							facts: form.facts,
							steps: form.steps,
						},
					}),
					(s) => setForm(toAboutForm(s.about)),
				)
			}
		>
			<label className="admin-field">
				<span>Heading</span>
				<input type="text" value={form.heading} maxLength={120} onChange={(e) => set({ heading: e.target.value })} />
				<Err text={errors["about.heading"]} />
			</label>
			<label className="admin-field">
				<span>Your story (leave an empty line between paragraphs)</span>
				<textarea rows={8} value={form.body} onChange={(e) => set({ body: e.target.value })} />
			</label>
			<fieldset className="admin-field">
				<legend>Quick facts (up to {SETTINGS_LIMITS.facts}): big number, small label</legend>
				{form.facts.map((f, i) => (
					<div className="admin-row" key={i}>
						<input
							type="text"
							className="admin-input-short"
							placeholder="150+"
							aria-label="Number"
							value={f.value}
							maxLength={20}
							onChange={(e) => set({ facts: form.facts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
						/>
						<input
							type="text"
							placeholder="Weddings shot"
							aria-label="Label"
							value={f.label}
							maxLength={60}
							onChange={(e) => set({ facts: form.facts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
						/>
						<MoveButtons index={i} count={form.facts.length} onMove={(to) => set({ facts: move(form.facts, i, to) })} onRemove={() => set({ facts: form.facts.filter((_, j) => j !== i) })} />
					</div>
				))}
				{form.facts.length < SETTINGS_LIMITS.facts && (
					<button type="button" className="admin-link" onClick={() => set({ facts: [...form.facts, { value: "", label: "" }] })}>
						+ Add a fact
					</button>
				)}
			</fieldset>
			<fieldset className="admin-field">
				<legend>How I work (up to {SETTINGS_LIMITS.steps} steps)</legend>
				{form.steps.map((st, i) => (
					<div className="admin-step" key={i}>
						<div className="admin-row">
							<strong>{i + 1}.</strong>
							<input
								type="text"
								placeholder="Step title"
								aria-label="Step title"
								value={st.title}
								maxLength={60}
								onChange={(e) => set({ steps: form.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })}
							/>
							<MoveButtons index={i} count={form.steps.length} onMove={(to) => set({ steps: move(form.steps, i, to) })} onRemove={() => set({ steps: form.steps.filter((_, j) => j !== i) })} />
						</div>
						<textarea
							rows={2}
							placeholder="What happens in this step"
							aria-label="Step text"
							value={st.text}
							maxLength={400}
							onChange={(e) => set({ steps: form.steps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
						/>
					</div>
				))}
				{form.steps.length < SETTINGS_LIMITS.steps && (
					<button type="button" className="admin-link" onClick={() => set({ steps: [...form.steps, { title: "", text: "" }] })}>
						+ Add a step
					</button>
				)}
			</fieldset>
			<p className="admin-hint">Facts and steps with an empty field are skipped when saving.</p>
		</Card>
	);
}
