/** Contact-form validation, shared by the form (client) and /api/contact (Worker). */

/** `minFillMs`: a form sent sooner than this after the page loaded is treated as a bot. */
export const CONTACT_LIMITS = { name: 100, email: 254, phone: 30, message: 5000, minMessage: 10, minFillMs: 3000 } as const;

export const SHOOT_TYPES = ["Wedding", "Portrait", "Commercial", "Event", "Video", "Other"] as const;

export interface ContactInput {
	name: string;
	email: string;
	phone: string;
	shootType: string;
	message: string;
	/** Honeypot: real people leave it empty. */
	website: string;
	/** When the form appeared (ms since epoch), for the fill-time check; null if not sent. */
	startedAt: number | null;
}

export type ContactErrors = Partial<Record<Exclude<keyof ContactInput, "startedAt">, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseContact(raw: unknown): { data: ContactInput; errors: ContactErrors } {
	const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
	const data: ContactInput = {
		name: str(o.name),
		email: str(o.email),
		phone: str(o.phone),
		shootType: str(o.shootType),
		message: str(o.message),
		website: str(o.website),
		startedAt: Number.isFinite(Number(o.startedAt)) && Number(o.startedAt) > 0 ? Number(o.startedAt) : null,
	};
	const errors: ContactErrors = {};
	if (!data.name) errors.name = "Please tell me your name.";
	else if (data.name.length > CONTACT_LIMITS.name) errors.name = "That name is too long.";
	if (!EMAIL_RE.test(data.email) || data.email.length > CONTACT_LIMITS.email)
		errors.email = "Please enter a valid email address.";
	if (data.phone.length > CONTACT_LIMITS.phone) errors.phone = "That phone number is too long.";
	if (data.shootType && !(SHOOT_TYPES as readonly string[]).includes(data.shootType))
		errors.shootType = "Please pick a shoot type.";
	if (data.message.length < CONTACT_LIMITS.minMessage)
		errors.message = "A few more words about your project, please.";
	else if (data.message.length > CONTACT_LIMITS.message) errors.message = "That message is too long.";
	return { data, errors };
}

/** Honeypot filled, or sent faster than a person could type it. The caller fakes success. */
export function contactLooksLikeBot(d: ContactInput, now = Date.now()): boolean {
	if (d.website) return true;
	return d.startedAt !== null && now - d.startedAt < CONTACT_LIMITS.minFillMs;
}

/** Plain-text email body (no HTML, so nothing from the visitor is ever rendered as markup). */
export function contactEmailText(d: ContactInput): string {
	return [
		`Name: ${d.name}`,
		`Email: ${d.email}`,
		`Phone: ${d.phone || "-"}`,
		`Shoot type: ${d.shootType || "-"}`,
		"",
		d.message,
	].join("\n");
}

/** Strip CR/LF so visitor input can never inject email headers. */
export const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 150);
