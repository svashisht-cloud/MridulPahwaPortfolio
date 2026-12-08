/** Mail routing is configured on the Worker. The public contact address is a separate site setting. */
export function contactDelivery(env: { SEND_EMAIL?: SendEmail; CONTACT_FROM_EMAIL?: string; CONTACT_TO_EMAIL?: string }) {
	const from = env.CONTACT_FROM_EMAIL?.trim();
	const to = env.CONTACT_TO_EMAIL?.trim();
	const usable = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/@example\.(com|net|org)$/i.test(email);
	if (!env.SEND_EMAIL || !from || !to || !usable(from) || !usable(to)) return null;
	return { mailer: env.SEND_EMAIL, from, to };
}
